# Vision AI

## Overview

Vision AI is a Flask-based intelligent image analysis and semantic search application. The application allows users to upload multiple images, analyze them using AI for text extraction and content description, and search through their image collections using natural language queries. It features user authentication, drag-and-drop file uploads, AI-powered analysis, semantic search capabilities, and a clean light-themed Bootstrap interface.

## Recent Changes (August 16, 2025)

- Fixed critical security vulnerability: Added user_id isolation to ChromaDB embeddings to prevent cross-user data access
- Moved processing status message to appear under "Uploaded Folders" section instead of search section
- Added auto-refresh functionality - folders automatically appear after processing completes without manual refresh
- Implemented proper user session isolation in both database queries and ChromaDB searches
- Added download functionality: Individual image downloads and bulk ZIP downloads of search results
- Enhanced search validation: Search now requires folder selection before allowing queries
- Updated login/register UI: Wider layout with clean white aesthetic, rounded corners, and better spacing

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: Vanilla JavaScript with Bootstrap 5 for UI components
- **Styling**: Custom CSS with Bootstrap's dark theme and Bootstrap Icons
- **File Upload**: Drag-and-drop interface with folder selection support
- **Image Display**: Grid-based thumbnail gallery with hover effects
- **State Management**: Class-based JavaScript architecture with Set collections for tracking selections

### Backend Architecture
- **Framework**: Flask with SQLAlchemy ORM for database operations
- **Database Models**: Two main entities - ScreenshotFolder and ScreenshotImage with one-to-many relationship
- **File Handling**: PIL (Python Imaging Library) for image validation and processing
- **Security**: Werkzeug's secure_filename and custom file validation
- **Middleware**: ProxyFix for handling proxy headers

### Data Storage
- **Database**: SQLite by default with PostgreSQL support via DATABASE_URL environment variable
- **File Storage**: Local filesystem with configurable upload directory
- **Connection Pooling**: SQLAlchemy connection pool with recycling and pre-ping enabled
- **Schema**: Foreign key relationships with cascade delete for data consistency

### API Structure
- **RESTful Endpoints**: JSON-based API for folder management and file operations
- **Upload Handling**: Multi-file upload with folder organization
- **Error Handling**: Structured JSON responses with success/error status
- **File Serving**: Static file serving for uploaded images

### Authentication & Security
- **Session Management**: Flask sessions with configurable secret key
- **File Validation**: Multiple layers including extension checking and PIL verification
- **Upload Limits**: Configurable file size limits (500MB default)
- **Path Security**: Secure filename generation and path handling

## External Dependencies

### Core Framework Dependencies
- **Flask**: Web framework for HTTP handling and routing
- **Flask-SQLAlchemy**: Database ORM and connection management
- **Werkzeug**: WSGI utilities and security helpers
- **PIL (Pillow)**: Image processing and validation

### Frontend Dependencies
- **Bootstrap 5**: CSS framework loaded via CDN for responsive design
- **Bootstrap Icons**: Icon library for UI elements
- **Replit Bootstrap Theme**: Custom dark theme styling

### Database Support
- **SQLite**: Default embedded database for development
- **PostgreSQL**: Production database support via DATABASE_URL configuration

### File Handling
- **UUID**: Unique identifier generation for file naming
- **OS Module**: File system operations and path management
- **Secure Filename**: Werkzeug utility for safe file naming

### Development Tools
- **Logging**: Python's built-in logging for debugging and monitoring
- **Environment Variables**: Configuration management for secrets and database URLs