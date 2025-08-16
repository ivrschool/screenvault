import os
import uuid
import zipfile
import tempfile
from flask import render_template, request, jsonify, send_from_directory, abort, send_file
from flask_login import login_required, current_user
from werkzeug.utils import secure_filename
from PIL import Image
from app import app, db
from models import ScreenshotFolder, ScreenshotImage, User
from openai_service import extract_text_and_description
from chroma_service import store_image_embedding, search_similar_images, get_collection_stats, delete_folder_embeddings, migrate_embeddings_add_user_id
from auth_routes import auth_bp
import logging
import threading

# Allowed image extensions
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'}

def allowed_file(filename):
    """Check if file has an allowed extension"""
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def is_valid_image(file_path):
    """Verify if file is a valid image using PIL"""
    try:
        with Image.open(file_path) as img:
            img.verify()
        return True
    except Exception:
        return False

# Register auth blueprint
app.register_blueprint(auth_bp)

@app.route('/')
@login_required
def index():
    """Main page for logged-in users"""
    return render_template('index.html')

@app.route('/api/folders', methods=['GET'])
@login_required
def get_folders():
    """Get all uploaded folders for current user"""
    try:
        folders = ScreenshotFolder.query.filter_by(user_id=current_user.id).order_by(ScreenshotFolder.created_at.desc()).all()
        return jsonify({
            'success': True,
            'folders': [folder.to_dict() for folder in folders]
        })
    except Exception as e:
        logging.error(f"Error getting folders: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/upload', methods=['POST'])
@login_required
def upload_folder():
    """Upload folder with screenshots"""
    try:
        if 'files' not in request.files:
            return jsonify({'success': False, 'error': 'No files provided'}), 400
        
        files = request.files.getlist('files')
        folder_name = request.form.get('folder_name', 'Untitled Folder')
        
        if not files or all(f.filename == '' for f in files):
            return jsonify({'success': False, 'error': 'No files selected'}), 400
        
        # Filter valid image files
        valid_files = []
        for file in files:
            if file and file.filename and allowed_file(file.filename):
                valid_files.append(file)
        
        if not valid_files:
            return jsonify({'success': False, 'error': 'No valid image files found'}), 400
        
        # Create folder record
        folder_uuid = str(uuid.uuid4())
        folder_path = os.path.join(app.config['UPLOAD_FOLDER'], folder_uuid)
        os.makedirs(folder_path, exist_ok=True)
        
        folder = ScreenshotFolder()
        folder.name = folder_name
        folder.path = folder_path
        folder.image_count = 0
        folder.user_id = current_user.id
        db.session.add(folder)
        db.session.flush()  # Get the folder ID
        
        saved_images = []
        for file in valid_files:
            try:
                # Generate unique filename
                file_uuid = str(uuid.uuid4())
                file_extension = file.filename.rsplit('.', 1)[1].lower()
                filename = f"{file_uuid}.{file_extension}"
                file_path = os.path.join(folder_path, filename)
                
                # Save file
                file.save(file_path)
                
                # Verify it's a valid image
                if not is_valid_image(file_path):
                    os.remove(file_path)
                    continue
                
                # Get file size
                file_size = os.path.getsize(file_path)
                
                # Create image record
                image = ScreenshotImage()
                image.filename = filename
                image.original_filename = secure_filename(file.filename)
                image.file_path = file_path
                image.file_size = file_size
                image.folder_id = folder.id
                db.session.add(image)
                saved_images.append(image)
                
            except Exception as e:
                logging.error(f"Error processing file {file.filename}: {e}")
                continue
        
        if not saved_images:
            # Clean up empty folder
            os.rmdir(folder_path)
            db.session.rollback()
            return jsonify({'success': False, 'error': 'No valid images could be processed'}), 400
        
        # Update folder image count
        folder.image_count = len(saved_images)
        db.session.commit()
        
        # Store image IDs for background processing (avoid passing SQLAlchemy objects between threads)
        image_ids = []
        for image in saved_images:
            image_ids.append(image.id)
        
        folder_id = folder.id
        folder_name = folder.name
        folder_path_for_bg = folder.path
        
        # Process images with OpenAI in background
        def process_images_with_ai():
            with app.app_context():
                try:
                    # Re-query images in this thread's session
                    images = ScreenshotImage.query.filter(ScreenshotImage.id.in_(image_ids)).all()
                    folder_obj = ScreenshotFolder.query.get(folder_id)
                    
                    if not images or not folder_obj:
                        logging.error("Could not find images or folder for AI processing")
                        return
                    
                    # Process AI analysis
                    for image in images:
                        try:
                            extracted_text, description = extract_text_and_description(image.file_path)
                            if extracted_text is not None and description is not None:
                                image.extracted_text = extracted_text
                                image.image_description = description
                                db.session.add(image)
                        except Exception as e:
                            logging.error(f"Error processing image {image.id}: {e}")
                            continue
                    
                    # Commit the AI analysis results
                    db.session.commit()
                    
                    # Now store embeddings with the committed results
                    folder_uuid = folder_path_for_bg.split('/')[-1]
                    for image in images:
                        if image.extracted_text or image.image_description:
                            try:
                                store_image_embedding(
                                    image_id=image.id,
                                    extracted_text=image.extracted_text or "",
                                    description=image.image_description or "",
                                    folder_name=folder_name,
                                    filename=image.filename,
                                    folder_path=folder_uuid,
                                    user_id=str(folder_obj.user_id)
                                )
                                logging.info(f"Stored embedding for image {image.id} with user_id {folder_obj.user_id}")
                            except Exception as e:
                                logging.error(f"Error storing embedding for image {image.id}: {e}")
                                continue
                    
                    logging.info(f"Successfully processed {len(images)} images with AI and stored embeddings")
                except Exception as e:
                    logging.error(f"Error processing images with AI: {e}")
                    try:
                        db.session.rollback()
                    except:
                        pass
        
        # Start background processing
        threading.Thread(target=process_images_with_ai, daemon=True).start()
        
        return jsonify({
            'success': True,
            'message': f'Successfully uploaded {len(saved_images)} images. AI analysis starting in background.',
            'folder': folder.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logging.error(f"Error uploading folder: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/folders/<int:folder_id>', methods=['DELETE'])
@login_required
def delete_folder(folder_id):
    """Delete a specific folder and its images"""
    try:
        folder = ScreenshotFolder.query.filter_by(id=folder_id, user_id=current_user.id).first_or_404()
        folder_name = folder.name
        
        # Delete embeddings from ChromaDB first
        delete_folder_embeddings(folder_name)
        
        # Delete physical files
        if os.path.exists(folder.path):
            for image in folder.images:
                if os.path.exists(image.file_path):
                    os.remove(image.file_path)
            os.rmdir(folder.path)
        
        # Delete from database
        db.session.delete(folder)
        db.session.commit()
        
        return jsonify({'success': True, 'message': 'Folder and all associated data deleted successfully'})
        
    except Exception as e:
        db.session.rollback()
        logging.error(f"Error deleting folder: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/folders/delete-multiple', methods=['POST'])
@login_required
def delete_multiple_folders():
    """Delete multiple folders"""
    try:
        data = request.get_json()
        folder_ids = data.get('folder_ids', []) if data else []
        
        if not folder_ids:
            return jsonify({'success': False, 'error': 'No folder IDs provided'}), 400
        
        folders = ScreenshotFolder.query.filter(ScreenshotFolder.id.in_(folder_ids), ScreenshotFolder.user_id == current_user.id).all()
        deleted_count = 0
        
        for folder in folders:
            try:
                # Delete embeddings from ChromaDB first
                delete_folder_embeddings(folder.name)
                
                # Delete physical files
                if os.path.exists(folder.path):
                    for image in folder.images:
                        if os.path.exists(image.file_path):
                            os.remove(image.file_path)
                    os.rmdir(folder.path)
                
                # Delete from database
                db.session.delete(folder)
                deleted_count += 1
                
            except Exception as e:
                logging.error(f"Error deleting folder {folder.id}: {e}")
                continue
        
        db.session.commit()
        
        return jsonify({
            'success': True,
            'message': f'Successfully deleted {deleted_count} folders'
        })
        
    except Exception as e:
        db.session.rollback()
        logging.error(f"Error deleting multiple folders: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/search', methods=['POST'])
@login_required
def search_screenshots():
    """Search screenshots using semantic similarity"""
    try:
        data = request.get_json()
        query = data.get('query', '').strip()
        top_k = data.get('top_k', 5)
        folder_ids = data.get('folder_ids', None)  # List of folder IDs to search in
        
        if not query:
            return jsonify({'success': False, 'error': 'Query is required'}), 400
        
        # Convert folder IDs to folder names if provided
        folder_names = None
        if folder_ids:
            folders = ScreenshotFolder.query.filter(ScreenshotFolder.id.in_(folder_ids), ScreenshotFolder.user_id == current_user.id).all()
            folder_names = [folder.name for folder in folders]
            logging.info(f"Searching in folders: {folder_names}")
        
        # Perform similarity search with user isolation
        results = search_similar_images(query, top_k, folder_names, current_user.id)
        
        return jsonify({
            'success': True,
            'query': query,
            'results': results,
            'total_results': len(results),
            'filtered_folders': folder_names
        })
        
    except Exception as e:
        logging.error(f"Error searching screenshots: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/processing-status', methods=['GET'])
@login_required
def get_processing_status():
    """Check if there are any images still being processed"""
    try:
        # Count images without extracted text AND description (still processing) for current user
        processing_images = ScreenshotImage.query.join(ScreenshotFolder).filter(
            ScreenshotFolder.user_id == current_user.id,
            db.or_(
                ScreenshotImage.extracted_text.is_(None),
                ScreenshotImage.image_description.is_(None),
                db.and_(
                    ScreenshotImage.extracted_text == "",
                    ScreenshotImage.image_description == ""
                )
            )
        ).count()
        
        # Count total images for current user
        total_images = ScreenshotImage.query.join(ScreenshotFolder).filter(ScreenshotFolder.user_id == current_user.id).count()
        
        is_processing = processing_images > 0
        
        return jsonify({
            'success': True,
            'is_processing': is_processing,
            'processing_count': processing_images,
            'total_images': total_images,
            'message': f'Processing {processing_images} images...' if is_processing else 'All images processed'
        })
    except Exception as e:
        logging.error(f"Error getting processing status: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/migrate-embeddings', methods=['POST'])
@login_required
def migrate_embeddings():
    """Migrate existing embeddings to include user_id"""
    try:
        # Only allow admin users to run this (you can modify this check as needed)
        if not current_user.is_authenticated:
            return jsonify({'success': False, 'error': 'Unauthorized'}), 403
        
        # Run the migration
        success = migrate_embeddings_add_user_id()
        
        if success:
            return jsonify({
                'success': True,
                'message': 'Embedding migration completed successfully'
            })
        else:
            return jsonify({
                'success': False,
                'error': 'Migration failed'
            }), 500
            
    except Exception as e:
        logging.error(f"Error during migration: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/stats', methods=['GET'])
@login_required
def get_search_stats():
    """Get ChromaDB collection statistics"""
    try:
        stats = get_collection_stats()
        return jsonify({
            'success': True,
            'stats': stats
        })
    except Exception as e:
        logging.error(f"Error getting stats: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/uploads/<path:filename>')
def uploaded_file(filename):
    """Serve uploaded files"""
    try:
        # Security check - ensure the file path is within uploads directory
        full_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        if not os.path.commonpath([app.config['UPLOAD_FOLDER'], full_path]) == app.config['UPLOAD_FOLDER']:
            abort(403)
        
        directory = os.path.dirname(full_path)
        filename = os.path.basename(full_path)
        
        return send_from_directory(directory, filename)
    except Exception as e:
        logging.error(f"Error serving file: {e}")
        abort(404)

@app.route('/api/download/image/<folder_uuid>/<filename>')
@login_required
def download_image(folder_uuid, filename):
    """Download a single image"""
    try:
        # Verify the folder belongs to the current user
        folder = ScreenshotFolder.query.filter_by(path=f"uploads/{folder_uuid}", user_id=current_user.id).first_or_404()
        
        # Verify the image exists in this folder
        image = ScreenshotImage.query.filter_by(folder_id=folder.id, filename=filename).first_or_404()
        
        file_path = image.file_path
        if not os.path.exists(file_path):
            abort(404)
        
        # Use original filename for download
        return send_file(
            file_path,
            as_attachment=True,
            download_name=image.original_filename,
            mimetype='application/octet-stream'
        )
        
    except Exception as e:
        logging.error(f"Error downloading image: {e}")
        abort(404)

@app.route('/api/download/search-results', methods=['POST'])
@login_required
def download_search_results():
    """Download search results as a ZIP file"""
    try:
        data = request.get_json()
        image_files = data.get('images', [])
        query = data.get('query', 'search-results')
        
        if not image_files:
            return jsonify({'success': False, 'error': 'No images to download'}), 400
        
        # Create a temporary file for the ZIP
        temp_file = tempfile.NamedTemporaryFile(delete=False, suffix='.zip')
        temp_path = temp_file.name
        temp_file.close()
        
        try:
            with zipfile.ZipFile(temp_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
                for img_data in image_files:
                    folder_uuid = img_data.get('folder_uuid')
                    filename = img_data.get('filename')
                    original_filename = img_data.get('original_filename', filename)
                    
                    if not folder_uuid or not filename:
                        continue
                    
                    # Verify the folder belongs to the current user
                    folder = ScreenshotFolder.query.filter_by(path=f"uploads/{folder_uuid}", user_id=current_user.id).first()
                    if not folder:
                        continue
                    
                    # Verify the image exists
                    image = ScreenshotImage.query.filter_by(folder_id=folder.id, filename=filename).first()
                    if not image or not os.path.exists(image.file_path):
                        continue
                    
                    # Add file to ZIP with folder structure
                    archive_name = f"{folder.name}/{original_filename}"
                    zipf.write(image.file_path, archive_name)
            
            # Clean filename for download
            safe_query = "".join(c for c in query if c.isalnum() or c in (' ', '-', '_')).rstrip()
            download_filename = f"{safe_query[:50]}-results.zip"
            
            def remove_temp_file():
                try:
                    os.unlink(temp_path)
                except:
                    pass
            
            # Schedule cleanup after sending file
            threading.Timer(30.0, remove_temp_file).start()
            
            return send_file(
                temp_path,
                as_attachment=True,
                download_name=download_filename,
                mimetype='application/zip'
            )
            
        except Exception as e:
            # Clean up temp file on error
            try:
                os.unlink(temp_path)
            except:
                pass
            raise e
            
    except Exception as e:
        logging.error(f"Error creating ZIP download: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.errorhandler(404)
def not_found_error(error):
    return jsonify({'success': False, 'error': 'Resource not found'}), 404

@app.errorhandler(500)
def internal_error(error):
    db.session.rollback()
    return jsonify({'success': False, 'error': 'Internal server error'}), 500
