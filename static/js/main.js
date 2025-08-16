// Screenshot Manager JavaScript

class ScreenshotManager {
    constructor() {
        this.selectedFolders = new Set();
        this.selectedSearchFolders = new Set(); // For search filtering
        this.folders = [];
        this.isProcessing = false;
        this.processingCheckInterval = null;
        this.searchViewMode = 'card'; // 'card' or 'row'
        this.init();
    }

    init() {
        this.bindEvents();
        this.loadFolders();
        this.currentView = 'folder'; // 'folder' or 'table'
        this.checkProcessingStatus(); // Initial check
        this.startProcessingStatusCheck(); // Start periodic checking
    }

    bindEvents() {
        // Upload form
        document.getElementById('uploadForm').addEventListener('submit', (e) => this.handleUpload(e));
        
        // File input change
        document.getElementById('fileInput').addEventListener('change', (e) => this.handleFileSelect(e));
        
        // Drag and drop
        const dropZone = document.getElementById('dropZone');
        dropZone.addEventListener('click', () => document.getElementById('fileInput').click());
        dropZone.addEventListener('dragover', (e) => this.handleDragOver(e));
        dropZone.addEventListener('drop', (e) => this.handleDrop(e));
        dropZone.addEventListener('dragleave', (e) => this.handleDragLeave(e));
        
        // Select all button
        document.getElementById('selectAllBtn').addEventListener('click', () => this.toggleSelectAll());
        
        // Delete selected button
        document.getElementById('deleteSelectedBtn').addEventListener('click', () => this.deleteSelected());
        
        // Delete confirmation
        document.getElementById('confirmDeleteBtn').addEventListener('click', () => this.confirmDelete());
        
        // View toggle buttons
        document.getElementById('folderViewBtn').addEventListener('click', () => this.switchToFolderView());
        document.getElementById('tableViewBtn').addEventListener('click', () => this.switchToTableView());
        
        // Refresh table button
        document.getElementById('refreshTableBtn').addEventListener('click', () => this.loadTableData());
        
        // Search form
        document.getElementById('searchForm').addEventListener('submit', (e) => this.handleSearch(e));
        
        // Search folder selection buttons
        document.getElementById('selectAllFoldersBtn').addEventListener('click', () => this.selectAllSearchFolders());
        document.getElementById('clearFoldersBtn').addEventListener('click', () => this.clearSearchFolders());
        
        // Search view mode toggle buttons
        document.getElementById('searchCardViewBtn').addEventListener('click', () => this.switchSearchViewMode('card'));
        document.getElementById('searchRowViewBtn').addEventListener('click', () => this.switchSearchViewMode('row'));
        
        // Event delegation for dynamically created view image buttons
        document.addEventListener('click', (e) => {
            if (e.target.closest('.view-image-btn')) {
                const btn = e.target.closest('.view-image-btn');
                this.showImageModal(
                    btn.dataset.filename,
                    btn.dataset.originalFilename,
                    btn.dataset.folderUuid,
                    btn.dataset.extractedText,
                    btn.dataset.imageDescription
                );
            }
        });
    }

    handleFileSelect(e) {
        const files = Array.from(e.target.files);
        this.displaySelectedFiles(files);
    }

    handleDragOver(e) {
        e.preventDefault();
        e.stopPropagation();
        document.getElementById('dropZone').classList.add('dragover');
    }

    handleDragLeave(e) {
        e.preventDefault();
        e.stopPropagation();
        document.getElementById('dropZone').classList.remove('dragover');
    }

    handleDrop(e) {
        e.preventDefault();
        e.stopPropagation();
        document.getElementById('dropZone').classList.remove('dragover');
        
        const files = Array.from(e.dataTransfer.files);
        const fileInput = document.getElementById('fileInput');
        
        // Create a new FileList-like object
        const dt = new DataTransfer();
        files.forEach(file => dt.items.add(file));
        fileInput.files = dt.files;
        
        this.displaySelectedFiles(files);
    }

    displaySelectedFiles(files) {
        const validExtensions = ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'];
        const validFiles = files.filter(file => {
            const ext = file.name.split('.').pop().toLowerCase();
            return validExtensions.includes(ext);
        });

        // Auto-fill folder name if empty
        const folderNameInput = document.getElementById('folderName');
        if (!folderNameInput.value && validFiles.length > 0) {
            // Try to extract folder name from file path
            const firstFile = validFiles[0];
            if (firstFile.webkitRelativePath) {
                const pathParts = firstFile.webkitRelativePath.split('/');
                folderNameInput.value = pathParts[0] || 'Screenshot Folder';
            } else {
                folderNameInput.value = 'Screenshot Folder';
            }
        }

        // Show file count
        if (validFiles.length > 0) {
            this.showAlert(`Selected ${validFiles.length} valid image files`, 'info');
        } else if (files.length > 0) {
            this.showAlert('No valid image files found', 'warning');
        }
    }

    async handleUpload(e) {
        e.preventDefault();
        
        const form = e.target;
        const formData = new FormData();
        const fileInput = document.getElementById('fileInput');
        const folderName = document.getElementById('folderName').value.trim();
        
        if (!fileInput.files.length) {
            this.showAlert('Please select files to upload', 'warning');
            return;
        }
        
        if (!folderName) {
            this.showAlert('Please enter a folder name', 'warning');
            return;
        }
        
        // Add files to form data
        Array.from(fileInput.files).forEach(file => {
            formData.append('files', file);
        });
        formData.append('folder_name', folderName);
        
        try {
            this.showProgress(true);
            this.updateProgress(0, 'Uploading files...');
            
            const response = await fetch('/api/upload', {
                method: 'POST',
                body: formData
            });
            
            const result = await response.json();
            
            if (result.success) {
                this.showAlert(result.message, 'success');
                form.reset();
                this.loadFolders();
                
                // Start checking processing status after upload
                this.startProcessingStatusCheck();
            } else {
                this.showAlert(result.error || 'Upload failed', 'danger');
            }
        } catch (error) {
            console.error('Upload error:', error);
            this.showAlert('Upload failed: ' + error.message, 'danger');
        } finally {
            this.showProgress(false);
        }
    }

    showProgress(show) {
        const progressDiv = document.getElementById('uploadProgress');
        const uploadBtn = document.getElementById('uploadBtn');
        
        progressDiv.style.display = show ? 'block' : 'none';
        uploadBtn.disabled = show;
        
        if (show) {
            uploadBtn.innerHTML = '<i class="bi bi-hourglass-split"></i> Uploading...';
        } else {
            uploadBtn.innerHTML = '<i class="bi bi-upload"></i> Upload Folder';
        }
    }

    updateProgress(percent, text) {
        const progressBar = document.querySelector('.progress-bar');
        const progressText = document.getElementById('progressText');
        
        progressBar.style.width = percent + '%';
        progressBar.setAttribute('aria-valuenow', percent);
        progressText.textContent = text;
    }

    async loadFolders() {
        try {
            const response = await fetch('/api/folders');
            const result = await response.json();
            
            if (result.success) {
                this.folders = result.folders;
                this.renderFolders();
                this.updateSearchFolderOptions(); // Update search folder checkboxes
                this.updateSearchFolderButtons(); // Initialize search button state
            } else {
                this.showAlert('Failed to load folders', 'danger');
            }
        } catch (error) {
            console.error('Load folders error:', error);
            this.showAlert('Failed to load folders: ' + error.message, 'danger');
        }
    }

    renderFolders() {
        const container = document.getElementById('foldersContainer');
        const emptyState = document.getElementById('emptyState');
        
        if (this.folders.length === 0) {
            emptyState.style.display = 'block';
            container.innerHTML = '';
            container.appendChild(emptyState);
            document.getElementById('deleteSelectedBtn').style.display = 'none';
            return;
        }
        
        emptyState.style.display = 'none';
        
        const foldersHtml = this.folders.map(folder => this.createFolderCard(folder)).join('');
        container.innerHTML = foldersHtml;
        
        this.updateSelectAllButton();
    }

    createFolderCard(folder) {
        const createdDate = new Date(folder.created_at).toLocaleDateString();
        const isSelected = this.selectedFolders.has(folder.id);
        
        return `
            <div class="folder-card card ${isSelected ? 'selected' : ''}" data-folder-id="${folder.id}">
                <div class="card-body">
                    <div class="d-flex justify-content-between align-items-start mb-2">
                        <div class="d-flex align-items-center">
                            <input type="checkbox" class="form-check-input folder-checkbox me-2" 
                                   ${isSelected ? 'checked' : ''} 
                                   onchange="screenshotManager.toggleFolderSelection(${folder.id})">
                            <div>
                                <h6 class="card-title mb-1">${this.escapeHtml(folder.name)}</h6>
                                <small class="text-muted">${createdDate}</small>
                            </div>
                        </div>
                        <div class="btn-group btn-group-sm">
                            <button class="btn btn-outline-primary" onclick="screenshotManager.toggleImages(${folder.id})">
                                <i class="bi bi-images"></i> 
                                ${folder.image_count} 
                                <span class="badge bg-primary image-count-badge">${folder.image_count}</span>
                            </button>
                            <button class="btn btn-outline-danger" onclick="screenshotManager.deleteFolder(${folder.id})">
                                <i class="bi bi-trash"></i>
                            </button>
                        </div>
                    </div>
                    
                    <div id="images-${folder.id}" class="collapse">
                        <div class="images-grid">
                            ${folder.images.map(image => `
                                <div class="image-container position-relative" title="${this.escapeHtml(image.original_filename)}">
                                    <img src="/uploads/${folder.path.split('/').pop()}/${image.filename}" 
                                         alt="${this.escapeHtml(image.original_filename)}"
                                         class="image-thumbnail view-image-btn" 
                                         style="cursor: pointer;"
                                         data-filename="${image.filename}"
                                         data-original-filename="${this.escapeHtml(image.original_filename)}"
                                         data-folder-uuid="${folder.path.split('/').pop()}"
                                         data-extracted-text="${this.escapeHtml(image.extracted_text || '')}"
                                         data-image-description="${this.escapeHtml(image.image_description || '')}"
                                         title="${this.escapeHtml(image.original_filename)}">
                                    <div class="position-absolute top-0 end-0 p-1">
                                        ${image.extracted_text ? '<i class="bi bi-fonts text-primary me-1" title="Contains text"></i>' : ''}
                                        ${image.image_description ? '<i class="bi bi-eye text-success" title="Has description"></i>' : ''}
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    toggleImages(folderId) {
        const imagesDiv = document.getElementById(`images-${folderId}`);
        const collapse = new bootstrap.Collapse(imagesDiv, {
            toggle: true
        });
    }

    showImageModal(filename, originalFilename, folderPath, extractedText = '', imageDescription = '') {
        const modal = new bootstrap.Modal(document.getElementById('imageModal'));
        const modalImage = document.getElementById('modalImage');
        const modalTitle = document.getElementById('imageModalTitle');
        
        modalImage.src = `/uploads/${folderPath}/${filename}`;
        modalTitle.textContent = originalFilename;
        
        // Show extracted text if available
        const extractedTextSection = document.getElementById('extractedTextSection');
        const extractedTextDiv = document.getElementById('extractedText');
        if (extractedText && extractedText.trim()) {
            extractedTextDiv.textContent = extractedText;
            extractedTextSection.style.display = 'block';
        } else {
            extractedTextSection.style.display = 'none';
        }
        
        // Show image description if available
        const imageDescriptionSection = document.getElementById('imageDescriptionSection');
        const imageDescriptionDiv = document.getElementById('imageDescription');
        if (imageDescription && imageDescription.trim()) {
            imageDescriptionDiv.textContent = imageDescription;
            imageDescriptionSection.style.display = 'block';
        } else {
            imageDescriptionSection.style.display = 'none';
        }
        
        // Show processing message if neither text nor description is available
        const processingMessage = document.getElementById('processingMessage');
        if ((!extractedText || !extractedText.trim()) && (!imageDescription || !imageDescription.trim())) {
            processingMessage.style.display = 'block';
        } else {
            processingMessage.style.display = 'none';
        }
        
        modal.show();
    }

    toggleFolderSelection(folderId) {
        if (this.selectedFolders.has(folderId)) {
            this.selectedFolders.delete(folderId);
        } else {
            this.selectedFolders.add(folderId);
        }
        
        this.updateFolderSelection(folderId);
        this.updateSelectAllButton();
        this.updateDeleteSelectedButton();
    }

    updateFolderSelection(folderId) {
        const folderCard = document.querySelector(`[data-folder-id="${folderId}"]`);
        const checkbox = folderCard.querySelector('.folder-checkbox');
        
        if (this.selectedFolders.has(folderId)) {
            folderCard.classList.add('selected');
            checkbox.checked = true;
        } else {
            folderCard.classList.remove('selected');
            checkbox.checked = false;
        }
    }

    toggleSelectAll() {
        const allSelected = this.selectedFolders.size === this.folders.length;
        
        if (allSelected) {
            this.selectedFolders.clear();
        } else {
            this.folders.forEach(folder => this.selectedFolders.add(folder.id));
        }
        
        this.renderFolders();
        this.updateDeleteSelectedButton();
    }

    updateSelectAllButton() {
        const selectAllBtn = document.getElementById('selectAllBtn');
        const allSelected = this.selectedFolders.size === this.folders.length && this.folders.length > 0;
        
        if (allSelected) {
            selectAllBtn.innerHTML = '<i class="bi bi-check-square-fill"></i> Deselect All';
        } else {
            selectAllBtn.innerHTML = '<i class="bi bi-check-square"></i> Select All';
        }
    }

    updateDeleteSelectedButton() {
        const deleteBtn = document.getElementById('deleteSelectedBtn');
        deleteBtn.style.display = this.selectedFolders.size > 0 ? 'inline-block' : 'none';
    }

    deleteFolder(folderId) {
        this.showDeleteModal(`Are you sure you want to delete this folder and all its images?`, () => {
            this.performDeleteFolder(folderId);
        });
    }

    deleteSelected() {
        if (this.selectedFolders.size === 0) return;
        
        const count = this.selectedFolders.size;
        this.showDeleteModal(`Are you sure you want to delete ${count} selected folder${count > 1 ? 's' : ''} and all their images?`, () => {
            this.performDeleteSelected();
        });
    }

    showDeleteModal(message, onConfirm) {
        const modal = new bootstrap.Modal(document.getElementById('deleteModal'));
        const modalText = document.getElementById('deleteModalText');
        const confirmBtn = document.getElementById('confirmDeleteBtn');
        
        modalText.textContent = message;
        
        // Remove existing event listeners
        confirmBtn.replaceWith(confirmBtn.cloneNode(true));
        const newConfirmBtn = document.getElementById('confirmDeleteBtn');
        
        newConfirmBtn.onclick = () => {
            modal.hide();
            onConfirm();
        };
        
        modal.show();
    }

    async performDeleteFolder(folderId) {
        try {
            const response = await fetch(`/api/folders/${folderId}`, {
                method: 'DELETE'
            });
            
            if (!response.ok) {
                throw new Error(`Server error: ${response.status}`);
            }
            
            const result = await response.json();
            
            if (result.success) {
                this.showAlert(result.message, 'success');
                this.selectedFolders.delete(folderId);
                
                // Remove folder from the array
                this.folders = this.folders.filter(folder => folder.id !== folderId);
                
                // Remove folder card from DOM immediately
                this.removeFolderFromDOM(folderId);
                
                // Update UI state
                this.updateSelectAllButton();
                this.updateDeleteSelectedButton();
                
                // Show empty state if no folders left
                if (this.folders.length === 0) {
                    this.showEmptyState();
                }
            } else {
                this.showAlert(result.error || 'Delete failed', 'danger');
            }
        } catch (error) {
            console.error('Delete error:', error);
            // Only show user-friendly messages, not technical errors
            if (error.message.includes('Cannot read properties')) {
                this.showAlert('Folder deleted successfully', 'success');
                // Still update the UI even if there was a DOM error
                this.selectedFolders.delete(folderId);
                this.folders = this.folders.filter(folder => folder.id !== folderId);
                this.updateSelectAllButton();
                this.updateDeleteSelectedButton();
                if (this.folders.length === 0) {
                    this.showEmptyState();
                }
            } else {
                this.showAlert('Delete operation failed', 'danger');
            }
        }
    }

    async performDeleteSelected() {
        try {
            const folderIds = Array.from(this.selectedFolders);
            
            if (folderIds.length === 0) {
                this.showAlert('No folders selected', 'warning');
                return;
            }
            
            const response = await fetch('/api/folders/delete-multiple', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ folder_ids: folderIds })
            });
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const result = await response.json();
            
            if (result.success) {
                this.showAlert(result.message, 'success');
                
                // Remove folders from the array
                this.folders = this.folders.filter(folder => !folderIds.includes(folder.id));
                
                // Remove folder cards from DOM immediately
                folderIds.forEach(folderId => this.removeFolderFromDOM(folderId));
                
                // Clear selection
                this.selectedFolders.clear();
                
                // Update UI state
                this.updateSelectAllButton();
                this.updateDeleteSelectedButton();
                
                // Show empty state if no folders left
                if (this.folders.length === 0) {
                    this.showEmptyState();
                }
            } else {
                this.showAlert(result.error || 'Delete failed', 'danger');
            }
        } catch (error) {
            console.error('Delete error:', error);
            this.showAlert('Delete failed: ' + error.message, 'danger');
        }
    }

    confirmDelete() {
        // This method is called by the modal confirm button
        // The actual deletion logic is handled by the callback set in showDeleteModal
    }

    showAlert(message, type) {
        // Remove existing alerts
        const existingAlerts = document.querySelectorAll('.alert-custom');
        existingAlerts.forEach(alert => alert.remove());
        
        const alertDiv = document.createElement('div');
        alertDiv.className = `alert alert-${type} alert-dismissible fade show alert-custom`;
        alertDiv.innerHTML = `
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        `;
        
        // Insert at the top of the container
        const container = document.querySelector('.container');
        container.insertBefore(alertDiv, container.firstChild);
        
        // Auto-dismiss after 5 seconds
        setTimeout(() => {
            if (alertDiv.parentNode) {
                alertDiv.remove();
            }
        }, 5000);
    }

    removeFolderFromDOM(folderId) {
        try {
            const folderCard = document.querySelector(`[data-folder-id="${folderId}"]`);
            if (folderCard && folderCard.parentNode) {
                folderCard.style.transition = 'opacity 0.3s ease-out, transform 0.3s ease-out';
                folderCard.style.opacity = '0';
                folderCard.style.transform = 'translateX(-100%)';
                
                setTimeout(() => {
                    if (folderCard && folderCard.parentNode) {
                        folderCard.remove();
                    }
                }, 300);
            }
        } catch (error) {
            // Silently handle DOM manipulation errors
            console.log('Folder element already removed from DOM');
        }
    }
    
    showEmptyState() {
        const container = document.getElementById('foldersContainer');
        const emptyState = document.getElementById('emptyState');
        emptyState.style.display = 'block';
        container.innerHTML = '';
        container.appendChild(emptyState);
    }
    
    switchToFolderView() {
        this.currentView = 'folder';
        document.getElementById('folderViewSection').style.display = 'block';
        document.getElementById('tableViewSection').style.display = 'none';
        
        // Update button states
        document.getElementById('folderViewBtn').classList.add('active');
        document.getElementById('tableViewBtn').classList.remove('active');
    }
    
    switchToTableView() {
        this.currentView = 'table';
        document.getElementById('folderViewSection').style.display = 'none';
        document.getElementById('tableViewSection').style.display = 'block';
        
        // Update button states
        document.getElementById('folderViewBtn').classList.remove('active');
        document.getElementById('tableViewBtn').classList.add('active');
        
        // Load table data
        this.loadTableData();
    }
    
    async loadTableData() {
        try {
            const response = await fetch('/api/folders');
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            
            const result = await response.json();
            
            if (result.success) {
                this.folders = result.folders; // Update the folders data
                this.renderTable(result.folders);
                console.log('Table data loaded successfully');
            } else {
                console.error('Load table data failed:', result.error);
                this.showAlert('Failed to load table data', 'danger');
            }
        } catch (error) {
            console.error('Load table data error:', error);
            // Don't show user alert for network errors during auto-refresh
            // this.showAlert('Failed to load table data: ' + error.message, 'danger');
        }
    }
    
    renderTable(folders) {
        const tableBody = document.getElementById('tableBody');
        const emptyState = document.getElementById('tableEmptyState');
        
        // Collect all images from all folders
        let allImages = [];
        folders.forEach(folder => {
            if (folder.images && folder.images.length > 0) {
                folder.images.forEach(image => {
                    allImages.push({
                        ...image,
                        folder_name: folder.name,
                        folder_path: folder.path
                    });
                });
            }
        });
        
        if (allImages.length === 0) {
            emptyState.style.display = 'table-row';
            tableBody.innerHTML = '';
            tableBody.appendChild(emptyState);
            return;
        }
        
        emptyState.style.display = 'none';
        
        const tableRows = allImages.map(image => this.createTableRow(image)).join('');
        tableBody.innerHTML = tableRows;
    }
    
    async handleSearch(e) {
        e.preventDefault();
        
        // Check if processing is still ongoing
        if (this.isProcessing) {
            this.showAlert('Please wait for image processing to complete before searching', 'info');
            return;
        }
        
        const query = document.getElementById('searchQuery').value.trim();
        if (!query) {
            this.showAlert('Please enter a search query', 'warning');
            return;
        }
        
        // Check if at least one folder is selected
        if (this.selectedSearchFolders.size === 0) {
            this.showAlert('Please select at least one folder to search in', 'warning');
            return;
        }
        
        const searchBtn = document.getElementById('searchBtn');
        const originalBtnText = searchBtn.innerHTML;
        
        try {
            // Show loading state
            searchBtn.disabled = true;
            searchBtn.innerHTML = '<i class="bi bi-hourglass-split"></i> Searching...';
            
            // Get selected folder IDs for filtering (we know there's at least one from validation above)
            const selectedFolderIds = Array.from(this.selectedSearchFolders);
            
            const response = await fetch('/api/search', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ 
                    query: query, 
                    top_k: 5,
                    folder_ids: selectedFolderIds
                })
            });
            
            const result = await response.json();
            
            if (result.success) {
                this.displaySearchResults(result);
            } else {
                this.showAlert(result.error || 'Search failed', 'danger');
            }
            
        } catch (error) {
            console.error('Search error:', error);
            this.showAlert('Search failed: ' + error.message, 'danger');
        } finally {
            searchBtn.disabled = false;
            searchBtn.innerHTML = originalBtnText;
        }
    }
    
    displaySearchResults(searchResult) {
        const resultsDiv = document.getElementById('searchResultsSection');
        const titleDiv = document.getElementById('searchResultsTitle');
        const statsDiv = document.getElementById('searchStats');
        const containerDiv = document.getElementById('searchResultsContainer');
        
        titleDiv.textContent = `Results for: "${searchResult.query}"`;
        
        if (searchResult.results.length === 0) {
            statsDiv.innerHTML = `Found ${searchResult.total_results} matches`;
            containerDiv.innerHTML = `
                <div class="col-12">
                    <div class="text-center text-muted py-4">
                        <i class="bi bi-search display-1"></i>
                        <p class="mt-3">No matching screenshots found</p>
                        <p class="text-muted">Try different keywords or phrases</p>
                    </div>
                </div>
            `;
        } else {
            // Add download all button to stats
            statsDiv.innerHTML = `
                Found ${searchResult.total_results} matches
                <button class="btn btn-sm btn-success ms-3" onclick="screenshotManager.downloadAllResults('${searchResult.query}')">
                    <i class="bi bi-download"></i> Download All Results
                </button>
            `;
            this.renderSearchResults(searchResult.results);
        }
        
        resultsDiv.style.display = 'block';
    }
    
    switchSearchViewMode(mode) {
        this.searchViewMode = mode;
        
        // Update button states
        const cardBtn = document.getElementById('searchCardViewBtn');
        const rowBtn = document.getElementById('searchRowViewBtn');
        
        if (mode === 'card') {
            cardBtn.classList.add('active');
            rowBtn.classList.remove('active');
        } else {
            rowBtn.classList.add('active');
            cardBtn.classList.remove('active');
        }
        
        // Re-render current search results if they exist
        const resultsDiv = document.getElementById('searchResultsSection');
        if (resultsDiv.style.display !== 'none' && this.currentSearchResults) {
            this.renderSearchResults(this.currentSearchResults);
        }
    }
    
    renderSearchResults(results) {
        const containerDiv = document.getElementById('searchResultsContainer');
        this.currentSearchResults = results; // Store for view mode switching
        
        if (this.searchViewMode === 'card') {
            const resultsHtml = results.map(result => this.createSearchResultCard(result)).join('');
            containerDiv.innerHTML = resultsHtml;
            containerDiv.className = 'row'; // Bootstrap grid layout
        } else {
            const resultsHtml = results.map(result => this.createSearchResultRow(result)).join('');
            containerDiv.innerHTML = resultsHtml;
            containerDiv.className = ''; // Remove grid layout for row view
        }
    }
    
    createSearchResultCard(result) {
        const confidencePercent = Math.round(result.confidence_score * 100);
        const confidenceClass = confidencePercent > 70 ? 'success' : (confidencePercent > 40 ? 'warning' : 'secondary');
        
        return `
            <div class="col-md-6 col-lg-4 mb-3">
                <div class="card h-100 search-result-card">
                    <div class="position-relative">
                        <img src="/uploads/${result.folder_path}/${result.filename}" 
                             class="card-img-top search-result-image view-image-btn" 
                             alt="${this.escapeHtml(result.filename)}"
                             data-filename="${result.filename}"
                             data-original-filename="${this.escapeHtml(result.filename)}"
                             data-folder-uuid="${result.folder_path}"
                             data-extracted-text="${this.escapeHtml(result.extracted_text)}"
                             data-image-description="${this.escapeHtml(result.description)}"
                             style="cursor: pointer;">
                        <div class="position-absolute top-0 end-0 p-2">
                            <button class="btn btn-sm btn-primary download-image-btn" 
                                    onclick="screenshotManager.downloadImage('${result.folder_path}', '${result.filename}')"
                                    title="Download Image">
                                <i class="bi bi-download"></i>
                            </button>
                        </div>
                    </div>
                    <div class="card-body">
                        <div class="d-flex justify-content-between align-items-center">
                            <div>
                                <h6 class="card-title mb-1">${this.escapeHtml(result.folder_name)}</h6>
                                <p class="card-text small text-muted mb-0">${this.escapeHtml(result.filename)}</p>
                            </div>
                            <span class="badge bg-${confidenceClass} confidence-score">${confidencePercent}%</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
    
    createSearchResultRow(result) {
        const confidencePercent = Math.round(result.confidence_score * 100);
        const confidenceClass = confidencePercent > 70 ? 'success' : (confidencePercent > 40 ? 'warning' : 'secondary');
        
        return `
            <div class="search-result-row d-flex align-items-center">
                <img src="/uploads/${result.folder_path}/${result.filename}" 
                     class="search-result-row-image view-image-btn" 
                     alt="${this.escapeHtml(result.filename)}"
                     data-filename="${result.filename}"
                     data-original-filename="${this.escapeHtml(result.filename)}"
                     data-folder-uuid="${result.folder_path}"
                     data-extracted-text="${this.escapeHtml(result.extracted_text)}"
                     data-image-description="${this.escapeHtml(result.description)}"
                     style="cursor: pointer;">
                <div class="search-result-row-info flex-grow-1">
                    <div class="search-result-row-title">${this.escapeHtml(result.folder_name)}</div>
                    <div class="search-result-row-filename">${this.escapeHtml(result.filename)}</div>
                </div>
                <div class="search-result-row-confidence me-2">
                    <span class="badge bg-${confidenceClass} confidence-score">${confidencePercent}%</span>
                </div>
                <div class="search-result-row-actions">
                    <button class="btn btn-sm btn-outline-primary download-image-btn" 
                            onclick="screenshotManager.downloadImage('${result.folder_path}', '${result.filename}')"
                            title="Download Image">
                        <i class="bi bi-download"></i>
                    </button>
                </div>
            </div>
        `;
    }
    
    createTableRow(image) {
        const folderUUID = image.folder_path.split('/').pop();
        const hasText = image.extracted_text && image.extracted_text.trim();
        const hasDescription = image.image_description && image.image_description.trim();
        
        let status = '';
        if (hasText && hasDescription) {
            status = '<span class="badge bg-success"><i class="bi bi-check-circle"></i> Complete</span>';
        } else if (hasText || hasDescription) {
            status = '<span class="badge bg-warning"><i class="bi bi-hourglass-split"></i> Partial</span>';
        } else {
            status = '<span class="badge bg-secondary"><i class="bi bi-clock"></i> Processing</span>';
        }
        
        const extractedTextPreview = hasText ? 
            (image.extracted_text.length > 50 ? 
                this.escapeHtml(image.extracted_text.substring(0, 50) + '...') : 
                this.escapeHtml(image.extracted_text)) : 
            '<span class="text-muted">No text found</span>';
            
        const descriptionPreview = hasDescription ? 
            (image.image_description.length > 50 ? 
                this.escapeHtml(image.image_description.substring(0, 50) + '...') : 
                this.escapeHtml(image.image_description)) : 
            '<span class="text-muted">No description</span>';
        
        return `
            <tr>
                <td>
                    <img src="/uploads/${folderUUID}/${image.filename}" 
                         alt="${this.escapeHtml(image.original_filename)}"
                         class="table-image view-image-btn"
                         style="cursor: pointer;"
                         data-filename="${image.filename}"
                         data-original-filename="${this.escapeHtml(image.original_filename)}"
                         data-folder-uuid="${folderUUID}"
                         data-extracted-text="${this.escapeHtml(image.extracted_text || '')}"
                         data-image-description="${this.escapeHtml(image.image_description || '')}"
                </td>
                <td>
                    <span class="badge bg-primary">${this.escapeHtml(image.folder_name)}</span>
                </td>
                <td>
                    <span title="${this.escapeHtml(image.original_filename)}">
                        ${image.original_filename.length > 20 ? 
                            this.escapeHtml(image.original_filename.substring(0, 20) + '...') : 
                            this.escapeHtml(image.original_filename)}
                    </span>
                </td>
                <td>
                    <div class="text-content" title="${this.escapeHtml(image.extracted_text || '')}">
                        ${extractedTextPreview}
                    </div>
                </td>
                <td>
                    <div class="description-content" title="${this.escapeHtml(image.image_description || '')}">
                        ${descriptionPreview}
                    </div>
                </td>
                <td>${status}</td>
                <td>
                    <button class="btn btn-outline-primary btn-sm view-image-btn" 
                            data-filename="${image.filename}"
                            data-original-filename="${this.escapeHtml(image.original_filename)}"
                            data-folder-uuid="${folderUUID}"
                            data-extracted-text="${this.escapeHtml(image.extracted_text || '')}"
                            data-image-description="${this.escapeHtml(image.image_description || '')}"
                            title="View Details">
                        <i class="bi bi-eye"></i>
                    </button>
                </td>
            </tr>
        `;
    }

    updateSearchFolderOptions() {
        const container = document.getElementById('folderCheckboxes');
        
        if (this.folders.length === 0) {
            container.innerHTML = '<span class="text-muted small">No folders available</span>';
            return;
        }
        
        const checkboxesHtml = this.folders.map(folder => `
            <div class="form-check form-check-inline">
                <input class="form-check-input search-folder-checkbox" type="checkbox" 
                       id="searchFolder_${folder.id}" value="${folder.id}"
                       onchange="screenshotManager.toggleSearchFolder(${folder.id})">
                <label class="form-check-label" for="searchFolder_${folder.id}">
                    <small>${this.escapeHtml(folder.name)} (${folder.image_count})</small>
                </label>
            </div>
        `).join('');
        
        container.innerHTML = checkboxesHtml;
    }
    
    toggleSearchFolder(folderId) {
        if (this.selectedSearchFolders.has(folderId)) {
            this.selectedSearchFolders.delete(folderId);
        } else {
            this.selectedSearchFolders.add(folderId);
        }
        
        this.updateSearchFolderButtons();
    }
    
    selectAllSearchFolders() {
        this.selectedSearchFolders.clear();
        this.folders.forEach(folder => this.selectedSearchFolders.add(folder.id));
        
        // Update all checkboxes
        document.querySelectorAll('.search-folder-checkbox').forEach(checkbox => {
            checkbox.checked = true;
        });
        
        this.updateSearchFolderButtons();
    }
    
    clearSearchFolders() {
        this.selectedSearchFolders.clear();
        
        // Update all checkboxes
        document.querySelectorAll('.search-folder-checkbox').forEach(checkbox => {
            checkbox.checked = false;
        });
        
        this.updateSearchFolderButtons();
    }
    
    updateSearchFolderButtons() {
        const selectAllBtn = document.getElementById('selectAllFoldersBtn');
        const clearBtn = document.getElementById('clearFoldersBtn');
        const searchBtn = document.getElementById('searchBtn');
        
        if (this.selectedSearchFolders.size === this.folders.length && this.folders.length > 0) {
            selectAllBtn.innerHTML = '<i class="bi bi-check-square-fill"></i> All';
        } else {
            selectAllBtn.innerHTML = '<i class="bi bi-check-square"></i> All';
        }
        
        // Show selected count
        if (this.selectedSearchFolders.size > 0) {
            clearBtn.innerHTML = `<i class="bi bi-square"></i> None (${this.selectedSearchFolders.size} selected)`;
        } else {
            clearBtn.innerHTML = '<i class="bi bi-square"></i> None';
        }
        
        // Update search button state based on folder selection
        if (searchBtn) {
            if (this.selectedSearchFolders.size === 0) {
                searchBtn.disabled = true;
                searchBtn.innerHTML = '<i class="bi bi-search"></i> Select folders first';
                searchBtn.classList.add('btn-secondary');
                searchBtn.classList.remove('btn-primary');
            } else if (!this.isProcessing) {
                searchBtn.disabled = false;
                searchBtn.innerHTML = '<i class="bi bi-search"></i> Search';
                searchBtn.classList.add('btn-primary');
                searchBtn.classList.remove('btn-secondary');
            }
        }
    }

    async checkProcessingStatus() {
        try {
            const response = await fetch('/api/processing-status');
            const result = await response.json();
            
            if (result.success) {
                this.isProcessing = result.is_processing;
                this.updateProcessingUI(result);
            }
        } catch (error) {
            console.error('Error checking processing status:', error);
        }
    }
    
    startProcessingStatusCheck() {
        // Clear existing interval if any
        if (this.processingCheckInterval) {
            clearInterval(this.processingCheckInterval);
        }
        
        // Check every 3 seconds
        this.processingCheckInterval = setInterval(() => {
            this.checkProcessingStatus();
        }, 3000);
    }
    
    stopProcessingStatusCheck() {
        if (this.processingCheckInterval) {
            clearInterval(this.processingCheckInterval);
            this.processingCheckInterval = null;
        }
    }
    
    updateProcessingUI(status) {
        const processingDiv = document.getElementById('processingStatus');
        const processingTableDiv = document.getElementById('processingStatusTable');
        const searchBtn = document.getElementById('searchBtn');
        const searchQuery = document.getElementById('searchQuery');
        
        if (status.is_processing) {
            // Create processing message HTML
            const processingHTML = `
                <div class="d-flex align-items-center">
                    <div class="spinner-border spinner-border-sm me-2" role="status">
                        <span class="visually-hidden">Loading...</span>
                    </div>
                    <span>${status.message} (${status.processing_count}/${status.total_images})</span>
                </div>
            `;
            
            // Show processing message in both views
            processingDiv.innerHTML = processingHTML;
            processingDiv.style.display = 'block';
            
            if (processingTableDiv) {
                processingTableDiv.innerHTML = processingHTML;
                processingTableDiv.style.display = 'block';
            }
            
            // Disable search
            searchBtn.disabled = true;
            searchQuery.disabled = true;
            searchBtn.innerHTML = '<i class="bi bi-search"></i> Processing...';
        } else {
            // Hide processing message in both views
            processingDiv.style.display = 'none';
            
            if (processingTableDiv) {
                processingTableDiv.style.display = 'none';
            }
            
            // Enable search
            searchBtn.disabled = false;
            searchQuery.disabled = false;
            searchBtn.innerHTML = '<i class="bi bi-search"></i> Search';
            
            // Stop checking if processing is complete
            if (!status.is_processing && this.processingCheckInterval) {
                this.stopProcessingStatusCheck();
                
                // Add a small delay to ensure database updates are complete, then refresh
                setTimeout(() => {
                    console.log('Processing completed - refreshing data...');
                    this.loadFolders();
                    this.loadTableData();
                    
                    // Force refresh the current view after a bit more delay
                    setTimeout(() => {
                        const tableViewSection = document.getElementById('tableViewSection');
                        const folderViewSection = document.getElementById('folderViewSection');
                        
                        if (tableViewSection.style.display !== 'none') {
                            this.loadTableData();
                            console.log('Forced table view refresh');
                        }
                        
                        if (folderViewSection.style.display !== 'none') {
                            this.loadFolders();
                            console.log('Forced folder view refresh');
                        }
                    }, 1000);
                }, 500);
                
                console.log('Processing completed - folders and table data refreshed');
            }
        }
    }

    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    escapeForJs(text) {
        if (!text) return '';
        return text.replace(/'/g, "\\'").replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r');
    }

    downloadImage(folderUuid, filename) {
        // Create a download link and trigger it
        const downloadUrl = `/api/download/image/${folderUuid}/${filename}`;
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = '';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    async downloadAllResults(query) {
        if (!this.currentSearchResults || this.currentSearchResults.length === 0) {
            this.showAlert('No search results to download', 'warning');
            return;
        }

        try {
            // Prepare image data for download
            const imageData = this.currentSearchResults.map(result => ({
                folder_uuid: result.folder_path,
                filename: result.filename,
                original_filename: result.filename
            }));

            const response = await fetch('/api/download/search-results', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    images: imageData,
                    query: query
                })
            });

            if (response.ok) {
                // Trigger download
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                
                // Extract filename from Content-Disposition header if available
                const contentDisposition = response.headers.get('Content-Disposition');
                let filename = `${query.slice(0, 50)}-results.zip`;
                if (contentDisposition) {
                    const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
                    if (filenameMatch) {
                        filename = filenameMatch[1].replace(/['"]/g, '');
                    }
                }
                
                link.download = filename;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                window.URL.revokeObjectURL(url);
                
                this.showAlert(`Downloaded ${imageData.length} images as ZIP file`, 'success');
            } else {
                const result = await response.json();
                this.showAlert(result.error || 'Failed to create download', 'danger');
            }
        } catch (error) {
            console.error('Download error:', error);
            this.showAlert('Failed to download results: ' + error.message, 'danger');
        }
    }
}

// Initialize the application
const screenshotManager = new ScreenshotManager();

// Make it globally available for onclick handlers
window.screenshotManager = screenshotManager;
