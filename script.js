document.addEventListener('DOMContentLoaded', () => {
    const videoInput = document.getElementById('video-input');
    const sourceVideo = document.getElementById('source-video');
    const frameCanvas = document.getElementById('frame-canvas');
    const ctx = frameCanvas.getContext('2d');
    const cropOverlay = document.getElementById('crop-overlay');

    const frameSlider = document.getElementById('frame-slider');
    const frameCounter = document.getElementById('frame-counter');

    const aspectRatioW = document.getElementById('aspect-ratio-w');
    const aspectRatioH = document.getElementById('aspect-ratio-h');
    const lockAspectRatioBtn = document.getElementById('lock-aspect-ratio');

    const cropX = document.getElementById('crop-x');
    const cropY = document.getElementById('crop-y');
    const cropWidth = document.getElementById('crop-width');
    const cropHeight = document.getElementById('crop-height');
    const commandData = document.getElementById('ffmpeg-command-data');

    let totalFrames = 0;
    const FRAME_RATE = 30;
    let currentFrameIndex = 0;
    let frameData = [];
    let aspectRatio = 16 / 9;
    let isAspectRatioLocked = true;

    videoInput.addEventListener('change', handleFileUpload);
    frameSlider.addEventListener('input', handleSliderChange);
    lockAspectRatioBtn.addEventListener('click', handleAspectRatioLock);

    function handleFileUpload(e) {
        const file = e.target.files[0];
        if (!file) return;

        const videoURL = URL.createObjectURL(file);
        sourceVideo.src = videoURL;

        sourceVideo.addEventListener('loadedmetadata', () => {
            totalFrames = Math.floor(sourceVideo.duration * FRAME_RATE);
            frameData = new Array(totalFrames).fill(null);

            frameSlider.max = totalFrames - 1;
            frameSlider.value = 0;
            currentFrameIndex = 0;

            frameCanvas.width = sourceVideo.videoWidth;
            frameCanvas.height = sourceVideo.videoHeight;

            loadFrame(currentFrameIndex);
        });
    }

    function loadFrame(index) {
        const time = index / FRAME_RATE;
        sourceVideo.currentTime = time;
    }

    sourceVideo.addEventListener('seeked', () => {
        ctx.drawImage(sourceVideo, 0, 0, sourceVideo.videoWidth, sourceVideo.videoHeight);
        updateUIForFrame(currentFrameIndex);
    });


    function updateUIForFrame(index) {
        frameCounter.textContent = `${index} / ${totalFrames - 1}`;
        if (frameData[index]) {
            const data = frameData[index];
            updateOverlayFromData(data);
        } else {
            // Set a default position if no data exists for this frame
            const defaultData = { x: 50, y: 50, width: 200, height: 200 / aspectRatio };
            updateOverlayFromData(defaultData);
            saveCurrentCropData();
        }
        updateCommandOutput();
    }

    function handleSliderChange(e) {
        currentFrameIndex = parseInt(e.target.value, 10);
        loadFrame(currentFrameIndex);
    }

    function handleAspectRatioLock() {
        const w = parseInt(aspectRatioW.value, 10);
        const h = parseInt(aspectRatioH.value, 10);
        if (w > 0 && h > 0) {
            aspectRatio = w / h;
            isAspectRatioLocked = true;
            // Adjust current overlay to match new aspect ratio
            const currentWidth = parseFloat(cropOverlay.style.width);
            cropOverlay.style.height = `${currentWidth / aspectRatio}px`;
            saveCurrentCropData();
        }
    }

    function updateOverlayFromData(data) {
        cropOverlay.style.left = `${data.x}px`;
        cropOverlay.style.top = `${data.y}px`;
        cropOverlay.style.width = `${data.width}px`;
        cropOverlay.style.height = `${data.height}px`;
        updateInputsFromOverlay();
    }

    function updateInputsFromOverlay() {
        cropX.value = Math.round(parseFloat(cropOverlay.style.left));
        cropY.value = Math.round(parseFloat(cropOverlay.style.top));
        cropWidth.value = Math.round(parseFloat(cropOverlay.style.width));
        cropHeight.value = Math.round(parseFloat(cropOverlay.style.height));
    }

    function saveCurrentCropData() {
        if (currentFrameIndex >= 0 && currentFrameIndex < totalFrames) {
            frameData[currentFrameIndex] = {
                x: parseFloat(cropOverlay.style.left),
                y: parseFloat(cropOverlay.style.top),
                width: parseFloat(cropOverlay.style.width),
                height: parseFloat(cropOverlay.style.height)
            };
            updateCommandOutput();
        }
    }

    function updateCommandOutput() {
        commandData.value = JSON.stringify(frameData.map((data, i) => ({ frame: i, ...data })), null, 2);
    }

    // --- Interactivity for Crop Overlay ---
    let isDragging = false;
    let startX, startY;

    cropOverlay.addEventListener('mousedown', (e) => {
        if (e.target === cropOverlay) {
             isDragging = true;
             startX = e.clientX - cropOverlay.getBoundingClientRect().left;
             startY = e.clientY - cropOverlay.getBoundingClientRect().top;
        }
    });

    document.addEventListener('mousemove', (e) => {
        if (isDragging) {
            const parentRect = frameCanvas.getBoundingClientRect();
            let newX = e.clientX - parentRect.left - startX;
            let newY = e.clientY - parentRect.top - startY;

            // Clamp position within canvas bounds
            newX = Math.max(0, Math.min(newX, parentRect.width - cropOverlay.offsetWidth));
            newY = Math.max(0, Math.min(newY, parentRect.height - cropOverlay.offsetHeight));

            cropOverlay.style.left = `${newX}px`;
            cropOverlay.style.top = `${newY}px`;
            updateInputsFromOverlay();
        }
    });

    document.addEventListener('mouseup', () => {
        if (isDragging) {
            isDragging = false;
            saveCurrentCropData();
        }
    });

    const resizeObserver = new ResizeObserver(entries => {
        for (let entry of entries) {
            let { width, height } = entry.contentRect;
            if (isAspectRatioLocked) {
                // This is a simplified approach. A more robust solution
                // would track which handle is being dragged.
                // For now, we assume width is the primary driver.
                height = width / aspectRatio;
                cropOverlay.style.height = `${height}px`;
            }
            updateInputsFromOverlay();
            saveCurrentCropData();
        }
    });
    resizeObserver.observe(cropOverlay);
});
