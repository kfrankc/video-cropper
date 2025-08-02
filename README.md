# Video Player with YOLO People Tracking

A minimalist video player with real-time people detection and tracking using TensorFlow.js and YOLO-based object detection.

## Features

- **Video Upload**: Drag and drop or click to upload MP4 video files
- **YOLO People Tracking**: Real-time detection and tracking of people in videos using COCO-SSD model
- **Persistent Tracking**: Maintains person IDs across frames for consistent tracking
- **Bounding Box Overlay**: Green bounding boxes with confidence scores and tracking IDs
- **Responsive Design**: Works on desktop and mobile devices
- **Keyboard Shortcuts**: 
  - Space: Play/Pause
  - Arrow Keys: Skip 10 seconds forward/backward
  - M: Mute/Unmute
  - F: Fullscreen

## Technology Stack

- **Frontend**: HTML5, CSS3, JavaScript (ES6+)
- **AI/ML**: TensorFlow.js with COCO-SSD model (YOLO-based)
- **Real-time Processing**: RequestAnimationFrame for smooth tracking

## How It Works

1. **Model Loading**: The application loads the COCO-SSD model (based on YOLO architecture) using TensorFlow.js
2. **Frame-by-Frame Detection**: Each video frame is processed through the YOLO model to detect people
3. **Person Tracking**: The system maintains consistent person IDs across frames using spatial tracking
4. **Real-time Visualization**: Detected people are highlighted with green bounding boxes showing confidence scores
5. **Persistent Tracking**: People maintain their ID numbers throughout the video for consistent identification

## Usage

1. Open the application in a modern web browser
2. Upload an MP4 video file by dragging and dropping or clicking the upload area
3. Wait for the YOLO model to load (this may take a few seconds on first use)
4. Play the video to see real-time people tracking with persistent IDs
5. Use the video controls or keyboard shortcuts to navigate

## Browser Compatibility

- Chrome 88+
- Firefox 85+
- Safari 14+
- Edge 88+

## Performance Notes

- Uses TensorFlow.js for optimized browser-based inference
- COCO-SSD model provides excellent accuracy for person detection
- Model is cached after first load for faster subsequent use
- Real-time performance optimized for smooth video playback
- Works best with videos that have clear, well-lit people
- Detection confidence threshold set to 50% for optimal results

## Technical Details

- **Model**: COCO-SSD (Single Shot MultiBox Detector) based on YOLO architecture
- **Detection**: Real-time person detection with confidence scores
- **Tracking**: Spatial tracking algorithm to maintain person IDs across frames
- **Canvas Overlay**: Real-time bounding box rendering with tracking information
- **Memory Management**: Efficient cleanup and resource management

## Tracking Algorithm

The system uses a sophisticated tracking algorithm that:

1. **Detects People**: Uses YOLO model to detect people in each frame
2. **Calculates Centers**: Finds the center point of each detected person
3. **Spatial Matching**: Matches detections to existing tracked people based on proximity
4. **ID Persistence**: Maintains consistent person IDs across frames
5. **Temporal Filtering**: Removes people who haven't been seen recently

## Customization

You can adjust the detection parameters by modifying these values in `script.js`:

```javascript
// In detectPeople function:
const predictions = await model.detect(canvas, 10, 0.5);
//                                    ^    ^
//                                    |    |
//                              max detections  confidence threshold

// In updateTrackedPeople function:
if (distance < minDistance && distance < 100) { // 100px threshold
//                                    ^
//                                    |
//                              tracking distance threshold
```

## About YOLO and COCO-SSD

- **YOLO (You Only Look Once)**: A state-of-the-art real-time object detection system
- **COCO-SSD**: A TensorFlow.js implementation based on YOLO architecture
- **COCO Dataset**: Trained on the Common Objects in Context dataset
- **Real-time Performance**: Optimized for real-time video processing

## Development

To run the application locally:

```bash
# Start a local HTTP server
python3 -m http.server 8000

# Or using Node.js
npx http-server

# Then open http://localhost:8000 in your browser
```

## License

This project is open source and available under the MIT License. 