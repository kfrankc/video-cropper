document.addEventListener('DOMContentLoaded', function() {
    const uploadArea = document.getElementById('uploadArea');
    const videoInput = document.getElementById('videoInput');
    const videoSection = document.getElementById('videoSection');
    const videoPlayer = document.getElementById('videoPlayer');
    const videoName = document.getElementById('videoName');
    const videoSize = document.getElementById('videoSize');
    const uploadNewBtn = document.getElementById('uploadNewBtn');
    const overlayCanvas = document.getElementById('overlayCanvas');
    const trackingStatus = document.getElementById('trackingStatus');
    const trackingProgress = document.getElementById('trackingProgress');
    const progressFill = document.getElementById('progressFill');

    // People tracking variables
    let isTracking = false;
    let animationId = null;
    let model = null;
    let trackedPeople = new Map(); // Track people across frames
    let nextPersonId = 1;

    // Click to upload
    uploadArea.addEventListener('click', () => {
        videoInput.click();
    });

    // File input change
    videoInput.addEventListener('change', handleFileSelect);

    // Drag and drop functionality
    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('dragover');
    });

    uploadArea.addEventListener('dragleave', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
    });

    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleFile(files[0]);
        }
    });

    // Upload new video button
    uploadNewBtn.addEventListener('click', () => {
        resetToUploadState();
    });

    // Initialize YOLO model (COCO-SSD)
    async function initializeYOLOModel() {
        try {
            trackingStatus.textContent = 'Loading YOLO model...';
            trackingProgress.style.display = 'block';
            
            // Load COCO-SSD model (YOLO-based)
            model = await cocoSsd.load();
            
            trackingStatus.textContent = 'YOLO model loaded successfully! Ready to track people.';
            trackingProgress.style.display = 'none';
            console.log('YOLO model loaded successfully');
        } catch (error) {
            console.error('Error loading YOLO model:', error);
            trackingStatus.textContent = 'Error loading YOLO model. Please refresh the page.';
            trackingProgress.style.display = 'none';
        }
    }

    // Initialize on page load
    initializeYOLOModel();

    function handleFileSelect(e) {
        const file = e.target.files[0];
        if (file) {
            handleFile(file);
        }
    }

    function handleFile(file) {
        // Check if file is MP4
        if (!file.type.includes('mp4')) {
            alert('Please select an MP4 video file.');
            return;
        }

        // Create object URL for the video
        const videoURL = URL.createObjectURL(file);
        
        // Set video source
        videoPlayer.src = videoURL;
        
        // Update video info
        videoName.textContent = file.name;
        videoSize.textContent = formatFileSize(file.size);
        
        // Show video section and hide upload section
        document.querySelector('.upload-section').style.display = 'none';
        videoSection.style.display = 'block';
        
        // Load and play video
        videoPlayer.load();
        
        // Initialize tracking when video is loaded
        videoPlayer.addEventListener('loadeddata', () => {
            initializeTracking();
        });
    }

    function initializeTracking() {
        if (!model) {
            trackingStatus.textContent = 'Waiting for YOLO model to load...';
            return;
        }

        trackingStatus.textContent = 'Setting up people tracking...';
        
        // Reset tracking variables
        isTracking = false;
        trackedPeople.clear();
        nextPersonId = 1;
        
        // Stop any existing animation
        if (animationId) {
            cancelAnimationFrame(animationId);
        }

        // Set up canvas
        setupCanvas();
        
        // Start tracking when video plays
        videoPlayer.addEventListener('play', startTracking);
        videoPlayer.addEventListener('pause', stopTracking);
        videoPlayer.addEventListener('seeked', handleSeek);
        
        trackingStatus.textContent = 'Ready! Play the video to start people tracking.';
    }

    function setupCanvas() {
        const videoRect = videoPlayer.getBoundingClientRect();
        overlayCanvas.width = videoPlayer.videoWidth;
        overlayCanvas.height = videoPlayer.videoHeight;
        
        // Set canvas display size to match video
        overlayCanvas.style.width = videoPlayer.offsetWidth + 'px';
        overlayCanvas.style.height = videoPlayer.offsetHeight + 'px';
    }

    function startTracking() {
        if (isTracking || !model) return;
        
        isTracking = true;
        trackingStatus.textContent = 'Tracking people in real-time...';
        
        // Start the tracking loop
        trackFrame();
    }

    function stopTracking() {
        isTracking = false;
        trackingStatus.textContent = 'Tracking paused. Play to resume.';
        
        if (animationId) {
            cancelAnimationFrame(animationId);
        }
    }

    function trackFrame() {
        if (!isTracking || videoPlayer.paused || !model) return;

        try {
            // Create a canvas to capture the current video frame
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            
            canvas.width = videoPlayer.videoWidth;
            canvas.height = videoPlayer.videoHeight;
            
            // Draw current video frame to canvas
            ctx.drawImage(videoPlayer, 0, 0, canvas.width, canvas.height);
            
            // Detect people in the frame using YOLO
            detectPeople(canvas);
            
            // Continue tracking
            animationId = requestAnimationFrame(trackFrame);
            
        } catch (error) {
            console.error('Error in tracking frame:', error);
            // Continue tracking even if there's an error
            animationId = requestAnimationFrame(trackFrame);
        }
    }

    async function detectPeople(canvas) {
        try {
            // Run YOLO detection
            const predictions = await model.detect(canvas, 10, 0.5);
            
            // Filter for people only
            const peopleDetections = predictions.filter(prediction => 
                prediction.class === 'person'
            );
            
            // Update tracked people
            updateTrackedPeople(peopleDetections);
            
            // Draw bounding boxes
            drawPeopleBoxes();
            
        } catch (error) {
            console.error('Error detecting people:', error);
        }
    }

    function updateTrackedPeople(detections) {
        const currentTime = videoPlayer.currentTime;
        const newTrackedPeople = new Map();
        
        detections.forEach(detection => {
            const { bbox, score } = detection;
            const centerX = bbox[0] + bbox[2] / 2;
            const centerY = bbox[1] + bbox[3] / 2;
            
            // Find the closest existing tracked person
            let closestPerson = null;
            let minDistance = Infinity;
            
            trackedPeople.forEach((person, id) => {
                const distance = Math.sqrt(
                    Math.pow(centerX - person.centerX, 2) + 
                    Math.pow(centerY - person.centerY, 2)
                );
                
                if (distance < minDistance && distance < 100) { // 100px threshold
                    minDistance = distance;
                    closestPerson = { id, person };
                }
            });
            
            if (closestPerson) {
                // Update existing person
                const updatedPerson = {
                    ...closestPerson.person,
                    bbox: bbox,
                    score: score,
                    centerX: centerX,
                    centerY: centerY,
                    lastSeen: currentTime
                };
                newTrackedPeople.set(closestPerson.id, updatedPerson);
            } else {
                // New person detected
                const newPerson = {
                    bbox: bbox,
                    score: score,
                    centerX: centerX,
                    centerY: centerY,
                    firstSeen: currentTime,
                    lastSeen: currentTime
                };
                newTrackedPeople.set(nextPersonId++, newPerson);
            }
        });
        
        // Keep people who were seen recently (within 1 second)
        trackedPeople.forEach((person, id) => {
            if (currentTime - person.lastSeen < 1.0) {
                if (!newTrackedPeople.has(id)) {
                    newTrackedPeople.set(id, person);
                }
            }
        });
        
        trackedPeople = newTrackedPeople;
    }

    function drawPeopleBoxes() {
        const ctx = overlayCanvas.getContext('2d');
        
        // Clear previous drawings
        ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
        
        trackedPeople.forEach((person, id) => {
            const [x, y, width, height] = person.bbox;
            
            // Draw bounding box
            ctx.strokeStyle = '#00ff00';
            ctx.lineWidth = 3;
            ctx.strokeRect(x, y, width, height);
            
            // Draw label background
            const label = `Person ${id} ${(person.score * 100).toFixed(1)}%`;
            const labelWidth = ctx.measureText(label).width + 10;
            const labelHeight = 20;
            
            ctx.fillStyle = 'rgba(0, 255, 0, 0.8)';
            ctx.fillRect(x, y - labelHeight, labelWidth, labelHeight);
            
            // Draw label text
            ctx.fillStyle = '#000';
            ctx.font = '14px Arial';
            ctx.fillText(label, x + 5, y - 5);
            
            // Draw tracking ID indicator
            ctx.fillStyle = '#00ff00';
            ctx.beginPath();
            ctx.arc(x + width - 10, y + 10, 8, 0, 2 * Math.PI);
            ctx.fill();
            
            ctx.fillStyle = '#000';
            ctx.font = '12px Arial';
            ctx.fillText(id.toString(), x + width - 13, y + 15);
        });
    }

    function handleSeek() {
        // Clear bounding boxes when seeking
        const ctx = overlayCanvas.getContext('2d');
        ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
        
        // Reset tracked people when seeking
        trackedPeople.clear();
        nextPersonId = 1;
        
        // Restart tracking if video is playing
        if (!videoPlayer.paused && isTracking) {
            trackFrame();
        }
    }

    function resetToUploadState() {
        // Stop tracking
        stopTracking();
        
        // Clean up video
        videoPlayer.pause();
        videoPlayer.src = '';
        
        // Clear canvas
        const ctx = overlayCanvas.getContext('2d');
        ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
        
        // Reset file input
        videoInput.value = '';
        
        // Show upload section and hide video section
        document.querySelector('.upload-section').style.display = 'block';
        videoSection.style.display = 'none';
        
        // Clear video info
        videoName.textContent = '';
        videoSize.textContent = '';
        trackingStatus.textContent = 'Loading YOLO model...';
        trackingProgress.style.display = 'none';
    }

    function formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // Handle video errors
    videoPlayer.addEventListener('error', (e) => {
        console.error('Video error:', e);
        alert('Error loading video. Please try another file.');
        resetToUploadState();
    });

    // Handle window resize
    window.addEventListener('resize', () => {
        if (videoSection.style.display !== 'none') {
            setupCanvas();
        }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        if (videoSection.style.display !== 'none') {
            switch(e.code) {
                case 'Space':
                    e.preventDefault();
                    if (videoPlayer.paused) {
                        videoPlayer.play();
                    } else {
                        videoPlayer.pause();
                    }
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    videoPlayer.currentTime += 10;
                    break;
                case 'ArrowLeft':
                    e.preventDefault();
                    videoPlayer.currentTime -= 10;
                    break;
                case 'KeyM':
                    e.preventDefault();
                    videoPlayer.muted = !videoPlayer.muted;
                    break;
                case 'KeyF':
                    e.preventDefault();
                    if (document.fullscreenElement) {
                        document.exitFullscreen();
                    } else {
                        videoPlayer.requestFullscreen();
                    }
                    break;
            }
        }
    });
}); 