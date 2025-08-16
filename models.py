from app import db
from datetime import datetime
import json

class ScreenshotFolder(db.Model):
    __tablename__ = 'screenshot_folders'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)
    path = db.Column(db.String(500), nullable=False)
    image_count = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    # Relationship to images
    images = db.relationship('ScreenshotImage', backref='folder', lazy=True, cascade='all, delete-orphan')
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'path': self.path,
            'image_count': self.image_count,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'images': [img.to_dict() for img in (self.images or [])]
        }

class ScreenshotImage(db.Model):
    __tablename__ = 'screenshot_images'
    
    id = db.Column(db.Integer, primary_key=True)
    filename = db.Column(db.String(255), nullable=False)
    original_filename = db.Column(db.String(255), nullable=False)
    file_path = db.Column(db.String(500), nullable=False)
    file_size = db.Column(db.Integer)
    extracted_text = db.Column(db.Text, nullable=True)
    image_description = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    # Foreign key to folder
    folder_id = db.Column(db.Integer, db.ForeignKey('screenshot_folders.id'), nullable=False)
    
    def to_dict(self):
        return {
            'id': self.id,
            'filename': self.filename,
            'original_filename': self.original_filename,
            'file_path': self.file_path,
            'file_size': self.file_size,
            'extracted_text': self.extracted_text,
            'image_description': self.image_description,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'folder_id': self.folder_id
        }
