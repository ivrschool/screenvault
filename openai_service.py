import os
import base64
import json
from openai import OpenAI
import logging

# The newest OpenAI model is "gpt-4o" which was released May 13, 2024.
# Do not change this unless explicitly requested by the user
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY")
openai_client = OpenAI(api_key=OPENAI_API_KEY)

def encode_image_to_base64(image_path):
    """Convert image file to base64 string"""
    try:
        with open(image_path, "rb") as image_file:
            return base64.b64encode(image_file.read()).decode('utf-8')
    except Exception as e:
        logging.error(f"Error encoding image to base64: {e}")
        return None

def extract_text_and_description(image_path):
    """
    Extract text content and generate description for an image using OpenAI Vision API
    Returns: tuple (extracted_text, description)
    """
    try:
        # Encode image to base64
        base64_image = encode_image_to_base64(image_path)
        if not base64_image:
            return None, None
            
        response = openai_client.chat.completions.create(
            model="gpt-4o",
            messages=[
                {
                    "role": "system",
                    "content": """You are an expert at analyzing screenshots and images. 
                    Extract any visible text content and provide a detailed description of what's shown in the image.
                    Respond with JSON in this exact format:
                    {
                        "extracted_text": "All visible text content from the image, preserving line breaks and formatting where possible",
                        "description": "Detailed description of what's shown in the image, including UI elements, content, layout, etc."
                    }
                    
                    If no text is visible, set extracted_text to an empty string.
                    Always provide a thorough description of the image content."""
                },
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "text",
                            "text": "Analyze this screenshot/image and extract any text content and provide a detailed description."
                        },
                        {
                            "type": "image_url",
                            "image_url": {
                                "url": f"data:image/jpeg;base64,{base64_image}"
                            }
                        }
                    ]
                }
            ],
            response_format={"type": "json_object"},
            max_tokens=1000
        )
        
        content = response.choices[0].message.content
        if not content:
            return None, None
            
        result = json.loads(content)
        extracted_text = result.get("extracted_text", "")
        description = result.get("description", "")
        
        return extracted_text, description
        
    except Exception as e:
        logging.error(f"Error extracting text and description from image: {e}")
        return None, None

def batch_analyze_images(image_paths):
    """
    Analyze multiple images in batch
    Returns: list of tuples (image_path, extracted_text, description)
    """
    results = []
    for image_path in image_paths:
        try:
            extracted_text, description = extract_text_and_description(image_path)
            results.append((image_path, extracted_text, description))
        except Exception as e:
            logging.error(f"Error analyzing image {image_path}: {e}")
            results.append((image_path, None, None))
    
    return results