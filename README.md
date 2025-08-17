# Vision AI - Intelligent Screenshot Management

A comprehensive Flask web application for intelligent screenshot management, leveraging AI-powered image analysis, semantic search, and advanced file handling capabilities.

## Features

### 🔍 AI-Powered Analysis
- **Text Extraction**: Automatically extract text content from screenshots using OpenAI Vision API
- **Image Description**: Generate detailed descriptions of image content and UI elements
- **Semantic Search**: Search through your image collection using natural language queries

### 📁 Smart Organization
- **Folder Management**: Organize screenshots into folders with automatic metadata tracking
- **Bulk Upload**: Drag-and-drop multiple images with folder structure preservation
- **Processing Status**: Real-time status updates during AI analysis

### 🔐 User Authentication
- **Secure Sessions**: Individual user accounts with session management
- **Data Isolation**: Each user's data is completely isolated and secure
- **Multi-user Support**: Multiple users can use the application simultaneously

### 💾 Advanced Search & Storage
- **ChromaDB Integration**: Vector embeddings for semantic similarity search
- **PostgreSQL Database**: Robust data storage with relationship management
- **Download Functionality**: Individual image downloads and bulk ZIP downloads

### 🎨 Modern Interface
- **Bootstrap UI**: Clean, responsive interface with light theme design
- **Multiple View Modes**: Card and row view options for search results
- **Real-time Updates**: Auto-refresh when processing completes

## Technology Stack

### Backend
- **Flask**: Web framework for HTTP handling and routing
- **SQLAlchemy**: Database ORM and connection management
- **ChromaDB**: Vector database for semantic embeddings
- **OpenAI Vision API**: AI-powered image analysis and text extraction
- **PostgreSQL/SQLite**: Database support for development and production

### Frontend
- **Bootstrap 5**: CSS framework for responsive design
- **Vanilla JavaScript**: Dynamic frontend interactions
- **Bootstrap Icons**: Icon library for UI elements

### AI & Machine Learning
- **OpenAI GPT-4o Vision**: Latest AI model for image analysis
- **Text Embeddings**: Semantic search capabilities
- **Vector Similarity**: Advanced search ranking

## Installation & Setup

### Prerequisites
- Python 3.8+
- PostgreSQL (optional, SQLite included for development)
- OpenAI API key

### Environment Variables
Create a `.env` file with the following variables:
```bash
# Required
OPENAI_API_KEY=your_openai_api_key_here
SESSION_SECRET=your_secure_session_secret

# Optional (defaults to SQLite if not provided)
DATABASE_URL=postgresql://user:password@localhost/dbname
```

### Installation Steps
1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd vision-ai
   ```

2. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

3. **Initialize the database**
   ```bash
   python main.py
   ```

4. **Run the application**
   ```bash
   gunicorn --bind 0.0.0.0:5000 --reuse-port --reload main:app
   ```

5. **Access the application**
   Open your browser to `http://localhost:5000`

## Usage Guide

### Getting Started
1. **Create an Account**: Register a new user account or log in
2. **Upload Images**: Use the drag-and-drop interface to upload screenshots
3. **Wait for Processing**: AI analysis runs automatically in the background
4. **Search Your Images**: Use natural language to find specific screenshots

### Search Examples
- "login screen with username field"
- "error message about database connection"
- "dashboard with charts and graphs"
- "mobile app settings page"

### Folder Management
- Organize uploads by project, date, or category
- Select specific folders for targeted searches
- Bulk download search results as ZIP files

## API Endpoints

### Core Functionality
- `POST /api/upload-folder` - Upload and process images
- `POST /api/search` - Semantic search through images
- `GET /api/processing-status` - Check AI processing status
- `GET /api/folders` - List user folders
- `POST /api/download-search-results` - Download search results

### File Operations
- `GET /uploads/<path>` - Serve uploaded images
- `GET /api/download-image/<folder>/<filename>` - Download individual images

## Architecture

### Data Flow
1. **Upload**: Images uploaded via drag-and-drop interface
2. **Storage**: Files saved to local filesystem with UUID organization
3. **AI Processing**: Background thread processes images with OpenAI Vision API
4. **Embedding**: Text and descriptions converted to vector embeddings
5. **Search**: Natural language queries matched against embeddings
6. **Results**: Ranked results returned with confidence scores

### Security Features
- **User Isolation**: All data operations include user ID filtering
- **Secure File Handling**: PIL validation and secure filename generation
- **Session Management**: Flask sessions with configurable secret keys
- **Database Security**: Parameterized queries and ORM protection

## Development

### Project Structure
```
vision-ai/
├── app.py                 # Flask application setup
├── main.py               # Application entry point
├── routes.py             # API endpoints and routing
├── models.py             # Database models
├── openai_service.py     # AI integration
├── chroma_service.py     # Vector database operations
├── static/               # CSS, JS, and assets
├── templates/            # HTML templates
├── uploads/              # User uploaded files
└── chroma_db/           # ChromaDB storage
```

### Key Components
- **Flask App**: Core web application with SQLAlchemy integration
- **Background Processing**: Threaded AI analysis for non-blocking uploads
- **Vector Search**: ChromaDB for semantic similarity matching
- **File Management**: Secure upload handling with PIL validation

## Contributing

This project is developed for educational purposes. Contributions, suggestions, and improvements are welcome.

## License

**Educational Use Only**

Copyright © 2025 iverschoo.ai

This software is provided for educational purposes only. The use of this software is restricted to educational, research, and non-commercial purposes. Any commercial use, distribution, or modification of this software is strictly prohibited without explicit written permission from iverschoo.ai.

**Disclaimer**: This software is provided "as is" without warranty of any kind. The authors and iverschoo.ai shall not be liable for any damages arising from the use of this software.

## Support

For questions, issues, or educational inquiries, please contact iverschoo.ai.

---

**Vision AI** - Transforming screenshot management through artificial intelligence.