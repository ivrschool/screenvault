import chromadb
import chromadb.config
import os
import json
import logging
from openai import OpenAI
from typing import List, Tuple, Dict, Any, Optional

# Initialize OpenAI client for embeddings
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY")
openai_client = OpenAI(api_key=OPENAI_API_KEY)

# Initialize ChromaDB client
chroma_client = chromadb.PersistentClient(path="./chroma_db")

# Get or create collection for screenshots
collection_name = "screenshot_embeddings"
collection = chroma_client.get_or_create_collection(
    name=collection_name,
    metadata={"description": "Embeddings for screenshot text and descriptions"}
)

def get_embedding(text: str) -> List[float]:
    """Generate embedding for text using OpenAI"""
    try:
        response = openai_client.embeddings.create(
            input=text,
            model="text-embedding-3-small"  # More cost-effective than ada-002
        )
        return response.data[0].embedding
    except Exception as e:
        logging.error(f"Error generating embedding: {e}")
        return []

def store_image_embedding(image_id: str, extracted_text: str, description: str, 
                         folder_name: str, filename: str, folder_path: str, user_id: str = None) -> bool:
    """Store image embedding in ChromaDB"""
    try:
        # Combine text and description for embedding
        text_part = f"Text: {extracted_text}" if extracted_text.strip() else ""
        desc_part = f"Description: {description}" if description.strip() else ""
        
        # Create combined content
        parts = [part for part in [text_part, desc_part] if part]
        combined_content = "\n".join(parts)
        
        # Skip if no content to embed
        if not combined_content.strip():
            logging.info(f"No content to embed for image {image_id}")
            return False
        
        # Check if embedding already exists
        existing = collection.get(ids=[f"image_{image_id}"])
        if existing['ids']:
            logging.info(f"Embedding already exists for image {image_id}, skipping")
            return True
        
        # Generate embedding
        embedding = get_embedding(combined_content)
        if not embedding:
            return False
        
        # Store in ChromaDB
        collection.upsert(
            embeddings=[embedding],
            documents=[combined_content],
            metadatas=[{
                "image_id": str(image_id),
                "folder_name": folder_name,
                "filename": filename,
                "folder_path": folder_path,
                "extracted_text": extracted_text,
                "description": description,
                "user_id": str(user_id) if user_id else "unknown"
            }],
            ids=[f"image_{image_id}"]
        )
        
        logging.info(f"Stored embedding for image {image_id}")
        return True
        
    except Exception as e:
        logging.error(f"Error storing embedding for image {image_id}: {e}")
        return False

def search_similar_images(query: str, top_k: int = 5, folder_ids: Optional[List[str]] = None, user_id: str = None) -> List[Dict[str, Any]]:
    """Search for similar images based on query"""
    try:
        # Generate embedding for query
        query_embedding = get_embedding(query)
        if not query_embedding:
            return []
        
        # Search in ChromaDB with user and optional folder filtering
        # Get more results initially to ensure we have enough after filtering
        initial_results = top_k * 5  # Get 5x more to ensure enough results after user filtering
        
        results = collection.query(
            query_embeddings=[query_embedding],
            n_results=initial_results,
            include=["distances", "metadatas", "documents"]
        )
        
        # Filter results by user_id and optionally by folder names
        if results['metadatas'] and results['metadatas'][0]:
            filtered_indices = []
            for i, metadata in enumerate(results['metadatas'][0]):
                # Always filter by user_id if provided
                metadata_user_id = metadata.get('user_id')
                if user_id and metadata_user_id != str(user_id):
                    continue
                    
                # Filter by folder names if specified
                if folder_ids and len(folder_ids) > 0:
                    if metadata.get('folder_name') not in folder_ids:
                        continue
                
                filtered_indices.append(i)
                if len(filtered_indices) >= top_k:
                    break
            
            # Reconstruct results with filtered data
            if filtered_indices:
                results['distances'] = [[results['distances'][0][i] for i in filtered_indices]]
                results['metadatas'] = [[results['metadatas'][0][i] for i in filtered_indices]]
                results['documents'] = [[results['documents'][0][i] for i in filtered_indices]]
            else:
                # No matches for user/folders
                results['distances'] = [[]]
                results['metadatas'] = [[]]
                results['documents'] = [[]]
        
        # Format results
        search_results = []
        if results['distances'] and results['metadatas'] and results['documents']:
            for i, (distance, metadata, document) in enumerate(zip(
                results['distances'][0], 
                results['metadatas'][0], 
                results['documents'][0]
            )):
                # Convert distance to confidence score (lower distance = higher confidence)
                # ChromaDB cosine distance ranges from 0 to 2, where 0 is identical and 2 is opposite
                # We'll map this to a percentage where distance 0 = 100% and distance 2 = 0%
                confidence_score = max(0, (2 - distance) / 2)
                
                # Log for debugging
                logging.info(f"Search result: distance={distance}, confidence={confidence_score}")
                
                search_results.append({
                    'image_id': metadata['image_id'],
                    'folder_name': metadata['folder_name'],
                    'filename': metadata['filename'],
                    'folder_path': metadata['folder_path'],
                    'extracted_text': metadata['extracted_text'],
                    'description': metadata['description'],
                    'confidence_score': round(confidence_score, 3),
                    'distance': round(distance, 3)
                })
        
        return search_results
        
    except Exception as e:
        logging.error(f"Error searching similar images: {e}")
        return []

def update_image_embedding(image_id: str, extracted_text: str, description: str,
                          folder_name: str, filename: str, folder_path: str, user_id: str = None) -> bool:
    """Update existing image embedding"""
    return store_image_embedding(image_id, extracted_text, description, 
                                folder_name, filename, folder_path, user_id)

def delete_image_embedding(image_id: str) -> bool:
    """Delete image embedding from ChromaDB"""
    try:
        collection.delete(ids=[f"image_{image_id}"])
        logging.info(f"Deleted embedding for image {image_id}")
        return True
    except Exception as e:
        logging.error(f"Error deleting embedding for image {image_id}: {e}")
        return False

def delete_folder_embeddings(folder_name: str) -> bool:
    """Delete all embeddings for a specific folder"""
    try:
        # Get all embeddings for this folder
        existing_embeddings = collection.get(
            where={"folder_name": folder_name},
            include=["metadatas"]
        )
        
        if existing_embeddings['ids']:
            # Delete all embeddings for this folder
            collection.delete(ids=existing_embeddings['ids'])
            logging.info(f"Deleted {len(existing_embeddings['ids'])} embeddings for folder {folder_name}")
            return True
        else:
            logging.info(f"No embeddings found for folder {folder_name}")
            return True
            
    except Exception as e:
        logging.error(f"Error deleting folder embeddings for {folder_name}: {e}")
        return False

def get_collection_stats() -> Dict[str, Any]:
    """Get statistics about the ChromaDB collection"""
    try:
        count = collection.count()
        return {
            "total_embeddings": count,
            "collection_name": collection_name
        }
    except Exception as e:
        logging.error(f"Error getting collection stats: {e}")
        return {"total_embeddings": 0, "collection_name": collection_name}

def migrate_embeddings_add_user_id():
    """Migrate existing embeddings by adding user_id from database"""
    try:
        # Import here to avoid circular imports
        from models import ScreenshotImage, ScreenshotFolder
        from app import db
        
        # Get all existing embeddings without user_id
        all_embeddings = collection.get(include=["metadatas"])
        
        if not all_embeddings['ids']:
            logging.info("No embeddings to migrate")
            return True
        
        migrated_count = 0
        
        for i, (embedding_id, metadata) in enumerate(zip(all_embeddings['ids'], all_embeddings['metadatas'])):
            # Skip if already has user_id
            if metadata.get('user_id'):
                continue
                
            image_id = metadata.get('image_id')
            if not image_id:
                continue
                
            # Find the user_id from database
            try:
                image_record = db.session.query(ScreenshotImage).join(ScreenshotFolder).filter(
                    ScreenshotImage.id == int(image_id)
                ).first()
                
                if image_record and image_record.folder:
                    user_id = str(image_record.folder.user_id)
                    
                    # Update metadata to include user_id
                    updated_metadata = metadata.copy()
                    updated_metadata['user_id'] = user_id
                    
                    # Re-store the embedding with updated metadata
                    # Get the original embedding and document
                    embedding_data = collection.get(
                        ids=[embedding_id],
                        include=["embeddings", "documents", "metadatas"]
                    )
                    
                    if embedding_data['embeddings'] and embedding_data['documents']:
                        collection.upsert(
                            embeddings=embedding_data['embeddings'],
                            documents=embedding_data['documents'],
                            metadatas=[updated_metadata],
                            ids=[embedding_id]
                        )
                        migrated_count += 1
                        logging.info(f"Migrated embedding {embedding_id} with user_id {user_id}")
                    
            except Exception as e:
                logging.error(f"Error migrating embedding {embedding_id}: {e}")
                continue
        
        logging.info(f"Migration completed: {migrated_count} embeddings updated")
        return True
        
    except Exception as e:
        logging.error(f"Error during migration: {e}")
        return False