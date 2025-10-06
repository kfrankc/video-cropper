document.addEventListener('DOMContentLoaded', function() {
    const uploadArea = document.getElementById('uploadArea');
    const videoInput = document.getElementById('videoInput');
    const videoSection = document.getElementById('videoSection');
    const videoPlayer = document.getElementById('videoPlayer');
    const videoName = document.getElementById('videoName');
    const videoSize = document.getElementById('videoSize');
    const uploadNewBtn = document.getElementById('uploadNewBtn');
    const cropBtn = document.getElementById('cropBtn');
    const overlayCanvas = document.getElementById('overlayCanvas');
    const trackingStatus = document.getElementById('trackingStatus');
    const trackingProgress = document.getElementById('trackingProgress');
    const progressFill = document.getElementById('progressFill');
    const croppedVideoSection = document.getElementById('croppedVideoSection');
    const croppedVideoPlayer = document.getElementById('croppedVideoPlayer');
    const croppedVideoName = document.getElementById('croppedVideoName');
    const croppedVideoSize = document.getElementById('croppedVideoSize');
    const cropLoadingSection = document.getElementById('cropLoadingSection');
    const cropLoadingTitle = document.getElementById('cropLoadingTitle');
    const cropLoadingStatus = document.getElementById('cropLoadingStatus');
    const cropProgressFill = document.getElementById('cropProgressFill');
    const cropProgressText = document.getElementById('cropProgressText');
    const cropTimeEstimate = document.getElementById('cropTimeEstimate');

    // People tracking variables
    let isTracking = false;
    let animationId = null;
    let model = null;
    let trackedPeople = new Map(); // Track people across frames
    let nextPersonId = 1;
    let originalVideoFile = null;
    let isCropping = false;
    let allFrameData = []; // Store all frame data for processing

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

    // Crop button
    cropBtn.addEventListener('click', () => {
        if (!isCropping && trackedPeople.size > 0) {
            cropVideoToPerson();
        }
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

        // Store original file
        originalVideoFile = file;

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
        
        // Hide cropped video section
        croppedVideoSection.style.display = 'none';
        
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
        allFrameData = [];
        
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
        
        // Enable crop button when tracking starts
        cropBtn.disabled = false;
        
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
            
            // Store frame data for later processing
            const frameData = {
                canvas: canvas,
                timestamp: videoPlayer.currentTime,
                imageData: ctx.getImageData(0, 0, canvas.width, canvas.height)
            };
            allFrameData.push(frameData);
            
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

    async function cropVideoToPerson() {
        if (trackedPeople.size === 0) {
            alert('No people detected in the video. Please play the video to start tracking.');
            return;
        }

        isCropping = true;
        cropBtn.disabled = true;
        cropBtn.textContent = 'Cropping...';
        
        // Show loading indicator
        cropLoadingSection.style.display = 'block';
        croppedVideoSection.style.display = 'none';
        
        // Initialize progress tracking
        const startTime = Date.now();
        const videoDuration = videoPlayer.duration;
        const totalFrames = Math.ceil(videoDuration * 30); // 30 FPS
        
        // Update loading status
        cropLoadingTitle.textContent = 'Processing Video Crop...';
        cropLoadingStatus.textContent = `Processing ${totalFrames} frames (${videoDuration.toFixed(1)}s video)...`;
        cropProgressFill.style.width = '0%';
        cropProgressText.textContent = '0%';
        cropTimeEstimate.textContent = 'Estimated time: Calculating...';

        try {
            // Get the first tracked person
            const personId = Array.from(trackedPeople.keys())[0];
            
            // Create cropped video using a different approach
            const croppedVideoBlob = await createCroppedVideoMP4(personId, (progress) => {
                // Update progress
                const processedFrames = Math.floor(progress * totalFrames);
                const percentage = Math.round(progress * 100);
                cropProgressFill.style.width = percentage + '%';
                cropProgressText.textContent = percentage + '%';
                
                // Calculate time estimate
                const elapsedTime = Date.now() - startTime;
                if (progress > 0) {
                    const estimatedTotalTime = elapsedTime / progress;
                    const remainingTime = estimatedTotalTime - elapsedTime;
                    const remainingSeconds = Math.round(remainingTime / 1000);
                    cropTimeEstimate.textContent = `Estimated time remaining: ${remainingSeconds}s`;
                }
                
                cropLoadingStatus.textContent = `Processing frame ${processedFrames} of ${totalFrames}...`;
            });
            
            // Hide loading indicator
            cropLoadingSection.style.display = 'none';
            
            // Display the cropped video
            displayCroppedVideo(croppedVideoBlob);
            
            trackingStatus.textContent = 'Video cropped successfully!';
            
        } catch (error) {
            console.error('Error cropping video:', error);
            trackingStatus.textContent = 'Error cropping video. Please try again.';
            alert('Error cropping video. Please try again.');
            
            // Hide loading indicator on error
            cropLoadingSection.style.display = 'none';
        } finally {
            isCropping = false;
            cropBtn.disabled = false;
            cropBtn.textContent = 'Crop to 9:16';
        }
    }

    async function createCroppedVideoMP4(personId, onProgress) {
        return new Promise((resolve, reject) => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            
            // Set canvas size - keep original height, crop width to 9:16 aspect ratio
            const originalWidth = videoPlayer.videoWidth;
            const originalHeight = videoPlayer.videoHeight;
            
            // Calculate target width for 9:16 aspect ratio while keeping original height
            const targetHeight = originalHeight;
            const targetWidth = Math.round((targetHeight * 9) / 16);
            
            canvas.width = targetWidth;
            canvas.height = targetHeight;
            
            // Create a MediaRecorder with MP4-compatible settings
            const stream = canvas.captureStream(30); // 30 FPS
            
            // Try different MIME types for better compatibility
            let mimeType = 'video/webm;codecs=vp9';
            if (!MediaRecorder.isTypeSupported(mimeType)) {
                mimeType = 'video/webm;codecs=vp8';
            }
            if (!MediaRecorder.isTypeSupported(mimeType)) {
                mimeType = 'video/webm';
            }
            
            const mediaRecorder = new MediaRecorder(stream, { mimeType });
            
            const chunks = [];
            mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) {
                    chunks.push(e.data);
                }
            };
            
            mediaRecorder.onstop = () => {
                const blob = new Blob(chunks, { type: mimeType });
                resolve(blob);
            };
            
            mediaRecorder.onerror = (event) => {
                console.error('MediaRecorder error:', event);
                reject(new Error('Failed to create video'));
            };
            
            mediaRecorder.start();
            
            // Process the entire video from start to finish
            const video = videoPlayer;
            const duration = video.duration;
            const frameInterval = 1000 / 30; // 30 FPS
            const totalFrames = Math.ceil(duration * 30); // 30 FPS
            let currentFrame = 0;
            let currentTime = 0;
            
            // Smooth panning variables
            let currentCropX = originalWidth / 2 - targetWidth / 2; // Start at center
            let targetCropX = currentCropX;
            let smoothFactor = 0.15; // Controls smoothness (0.1 = very smooth, 0.3 = less smooth)
            let maxPanSpeed = 50; // Maximum pixels per frame for panning
            
            function processFrame() {
                if (currentTime >= duration) {
                    mediaRecorder.stop();
                    return;
                }
                
                // Seek to the current time
                video.currentTime = currentTime;
                
                video.onseeked = () => {
                    // Create a canvas to capture the current frame
                    const frameCanvas = document.createElement('canvas');
                    const frameCtx = frameCanvas.getContext('2d');
                    frameCanvas.width = originalWidth;
                    frameCanvas.height = originalHeight;
                    
                    // Draw the current video frame
                    frameCtx.drawImage(video, 0, 0, originalWidth, originalHeight);
                    
                    // Get person position for this frame
                    let person = null;
                    let centerX = originalWidth / 2; // Default to center if no person detected
                    let centerY = originalHeight / 2;
                    
                    // Find the closest tracked person data for this time
                    trackedPeople.forEach((trackedPerson, id) => {
                        if (trackedPerson.firstSeen <= currentTime && trackedPerson.lastSeen >= currentTime) {
                            person = trackedPerson;
                        }
                    });
                    
                    // If we have person data for this frame, use it
                    if (person) {
                        const [x, y, width, height] = person.bbox;
                        centerX = x + width / 2;
                        centerY = y + height / 2;
                    } else {
                        // If no person detected, try to detect in this frame
                        detectPersonInFrame(frameCanvas).then(detectedPerson => {
                            if (detectedPerson) {
                                const [x, y, width, height] = detectedPerson.bbox;
                                centerX = x + width / 2;
                                centerY = y + height / 2;
                            }
                            processSmoothCrop(frameCanvas, centerX, centerY);
                        }).catch(() => {
                            // If detection fails, use center
                            processSmoothCrop(frameCanvas, centerX, centerY);
                        });
                        return;
                    }
                    
                    processSmoothCrop(frameCanvas, centerX, centerY);
                };
            }
            
            function processSmoothCrop(frameCanvas, centerX, centerY) {
                // Calculate ideal crop position (center on person)
                const idealCropX = centerX - (targetWidth / 2);
                
                // Constrain ideal position within video bounds
                const constrainedIdealX = Math.max(0, Math.min(idealCropX, originalWidth - targetWidth));
                
                // Smooth interpolation between current and target position
                const distance = constrainedIdealX - currentCropX;
                const maxDistance = maxPanSpeed; // Limit maximum movement per frame
                
                if (Math.abs(distance) > maxDistance) {
                    // If distance is too large, move at maximum speed
                    const direction = distance > 0 ? 1 : -1;
                    targetCropX = currentCropX + (direction * maxDistance);
                } else {
                    // Smooth interpolation
                    targetCropX = currentCropX + (distance * smoothFactor);
                }
                
                // Apply final constraints
                targetCropX = Math.max(0, Math.min(targetCropX, originalWidth - targetWidth));
                
                // Update current position for next frame
                currentCropX = targetCropX;
                
                // Draw the cropped frame
                drawCroppedFrame(frameCanvas, targetCropX);
            }
            
            function drawCroppedFrame(frameCanvas, cropX) {
                // Calculate crop area - use smooth crop position, keep full height
                const cropWidth = targetWidth;
                const cropHeight = originalHeight;
                const cropY = 0; // Start from top, keep full height
                
                // Draw cropped frame
                ctx.clearRect(0, 0, targetWidth, targetHeight);
                ctx.drawImage(
                    frameCanvas,
                    cropX, cropY, cropWidth, cropHeight,
                    0, 0, targetWidth, targetHeight
                );
                
                // Update progress
                currentFrame++;
                const progress = currentFrame / totalFrames;
                if (onProgress) {
                    onProgress(progress);
                }
                
                // Move to next frame
                currentTime += frameInterval / 1000;
                setTimeout(processFrame, frameInterval);
            }
            
            async function detectPersonInFrame(frameCanvas) {
                try {
                    const predictions = await model.detect(frameCanvas, 10, 0.5);
                    const peopleDetections = predictions.filter(prediction => 
                        prediction.class === 'person'
                    );
                    return peopleDetections.length > 0 ? peopleDetections[0] : null;
                } catch (error) {
                    console.error('Error detecting person in frame:', error);
                    return null;
                }
            }
            
            processFrame();
        });
    }

    function displayCroppedVideo(videoBlob) {
        // Create object URL for the cropped video
        const videoURL = URL.createObjectURL(videoBlob);
        croppedVideoPlayer.src = videoURL;
        
        // Update cropped video info
        croppedVideoName.textContent = `Cropped_${originalVideoFile.name}`;
        croppedVideoSize.textContent = formatFileSize(videoBlob.size);
        
        // Show cropped video section
        croppedVideoSection.style.display = 'block';
        
        // Load the cropped video
        croppedVideoPlayer.load();
        
        // Add success message
        const successMessage = document.createElement('p');
        successMessage.textContent = 'Video cropped successfully! The cropped video is ready for playback.';
        successMessage.style.color = '#28a745';
        successMessage.style.fontWeight = '500';
        successMessage.style.marginTop = '10px';
        
        // Clear any existing success messages
        const existingMessages = document.querySelectorAll('.cropped-video-info p:last-child');
        existingMessages.forEach(msg => {
            if (msg.style.color === 'rgb(40, 167, 69)') {
                msg.remove();
            }
        });
        
        const croppedVideoInfo = document.querySelector('.cropped-video-info');
        croppedVideoInfo.appendChild(successMessage);
    }

    function handleSeek() {
        // Clear bounding boxes when seeking
        const ctx = overlayCanvas.getContext('2d');
        ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
        
        // Reset tracked people when seeking
        trackedPeople.clear();
        nextPersonId = 1;
        allFrameData = [];
        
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
        
        // Reset crop button
        cropBtn.disabled = true;
        cropBtn.textContent = 'Crop to 9:16';
        
        // Hide cropped video section
        croppedVideoSection.style.display = 'none';
        
        // Show upload section and hide video section
        document.querySelector('.upload-section').style.display = 'block';
        videoSection.style.display = 'none';
        
        // Clear video info
        videoName.textContent = '';
        videoSize.textContent = '';
        trackingStatus.textContent = 'Loading YOLO model...';
        trackingProgress.style.display = 'none';
        
        // Reset variables
        originalVideoFile = null;
        isCropping = false;
        allFrameData = [];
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