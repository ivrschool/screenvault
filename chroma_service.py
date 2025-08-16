import chromadb
import chromadb.config
import os
import json
import logging
from openai import OpenAI
from typing import List, Tuple, Dict, Any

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
                         folder_name: str, filename: str, folder_path: str) -> bool:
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
                "description": description
            }],
            ids=[f"image_{image_id}"]
        )
        
        logging.info(f"Stored embedding for image {image_id}")
        return True
        
    except Exception as e:
        logging.error(f"Error storing embedding for image {image_id}: {e}")
        return False

def search_similar_images(query: str, top_k: int = 5) -> List[Dict[str, Any]]:
    """Search for similar images based on query"""
    try:
        # Generate embedding for query
        query_embedding = get_embedding(query)
        if not query_embedding:
            return []
        
        # Search in ChromaDB
        results = collection.query(
            query_embeddings=[query_embedding],
            n_results=top_k,
            include=["distances", "metadatas", "documents"]
        )
        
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
                          folder_name: str, filename: str, folder_path: str) -> bool:
    """Update existing image embedding"""
    return store_image_embedding(image_id, extracted_text, description, 
                                folder_name, filename, folder_path)

def delete_image_embedding(image_id: str) -> bool:
    """Delete image embedding from ChromaDB"""
    try:
        collection.delete(ids=[f"image_{image_id}"])
        logging.info(f"Deleted embedding for image {image_id}")
        return True
    except Exception as e:
        logging.error(f"Error deleting embedding for image {image_id}: {e}")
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