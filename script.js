document.addEventListener('DOMContentLoaded', () => {
    const videoInput = document.getElementById('video-input');
    const sourceVideo = document.getElementById('source-video');
    const frameCanvas = document.getElementById('frame-canvas');
    const ctx = frameCanvas.getContext('2d');
    const globalCropOverlay = document.getElementById('global-crop-overlay');
    const frameCropOverlay = document.getElementById('frame-crop-overlay');

    const playPauseBtn = document.getElementById('play-pause-btn');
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
    let globalCropData = { x: 50, y: 50, width: 200, height: 112.5 };
    let aspectRatio = 16 / 9;
    let isAspectRatioLocked = true;
    let isPlaying = false;
    let playbackInterval;

    videoInput.addEventListener('change', handleFileUpload);
    playPauseBtn.addEventListener('click', togglePlayback);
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

    function togglePlayback() {
        if (isPlaying) {
            clearInterval(playbackInterval);
            playPauseBtn.textContent = "Play";
        } else {
            playPauseBtn.textContent = "Pause";
            playbackInterval = setInterval(() => {
                let nextFrame = currentFrameIndex + 1;
                if (nextFrame >= totalFrames) {
                    nextFrame = 0; // Loop
                }
                frameSlider.value = nextFrame;
                handleSliderChange({ target: { value: nextFrame } });
            }, 1000 / FRAME_RATE);
        }
        isPlaying = !isPlaying;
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
        frameCounter.textContent = `${index} / ${totalFrames > 0 ? totalFrames -1 : 0}`;

        // Update global overlay
        updateOverlayFromData(globalCropOverlay, globalCropData);

        // Update frame-specific overlay
        if (frameData[index]) {
            frameCropOverlay.style.display = 'block';
            updateOverlayFromData(frameCropOverlay, frameData[index]);
        } else {
            frameCropOverlay.style.display = 'none';
        }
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
            globalCropData.height = globalCropData.width / aspectRatio;
            if(frameData[currentFrameIndex]) {
                frameData[currentFrameIndex].height = frameData[currentFrameIndex].width / aspectRatio;
            }
            updateUIForFrame(currentFrameIndex);
            updateCommandOutput();
        }
    }

    function updateOverlayFromData(overlay, data) {
        overlay.style.left = `${data.x}px`;
        overlay.style.top = `${data.y}px`;
        overlay.style.width = `${data.width}px`;
        overlay.style.height = `${data.height}px`;
        updateInputsFromOverlay();
    }

    function updateInputsFromOverlay() {
        const activeOverlayData = frameData[currentFrameIndex] || globalCropData;
        cropX.value = Math.round(activeOverlayData.x);
        cropY.value = Math.round(activeOverlayData.y);
        cropWidth.value = Math.round(activeOverlayData.width);
        cropHeight.value = Math.round(activeOverlayData.height);
    }

    function updateCommandOutput() {
        const effectiveFrameData = frameData.map((data, i) => {
            const effectiveData = data || globalCropData;
            return { frame: i, ...effectiveData };
        });
        commandData.value = JSON.stringify(effectiveFrameData, null, 2);
    }

    // --- Interactivity for Crop Overlays ---
    function setupOverlayInteractivity(overlay, getData, setData, isShiftRequired) {
        let isDragging = false;
        let startX, startY;

        overlay.addEventListener('mousedown', (e) => {
            if (isShiftRequired && !e.shiftKey) return;
            e.stopPropagation();
            isDragging = true;
            startX = e.clientX - overlay.getBoundingClientRect().left;
            startY = e.clientY - overlay.getBoundingClientRect().top;
        });

        document.addEventListener('mousemove', (e) => {
            if (isDragging) {
                const parentRect = frameCanvas.getBoundingClientRect();
                let newX = e.clientX - parentRect.left - startX;
                let newY = e.clientY - parentRect.top - startY;

                newX = Math.max(0, Math.min(newX, parentRect.width - overlay.offsetWidth));
                newY = Math.max(0, Math.min(newY, parentRect.height - overlay.offsetHeight));

                const currentData = getData();
                currentData.x = newX;
                currentData.y = newY;
                setData(currentData);

                updateOverlayFromData(overlay, currentData);
                updateInputsFromOverlay();
            }
        });

        document.addEventListener('mouseup', () => {
            if (isDragging) {
                isDragging = false;
                updateCommandOutput();
            }
        });

        const resizeObserver = new ResizeObserver(entries => {
            if (!overlay.offsetParent) return; // Ignore if hidden
            for (let entry of entries) {
                let { width, height } = entry.contentRect;
                const currentData = getData();

                if (isAspectRatioLocked) {
                    height = width / aspectRatio;
                    overlay.style.height = `${height}px`;
                }
                currentData.width = width;
                currentData.height = height;
                setData(currentData);
                updateInputsFromOverlay();
                updateCommandOutput();
            }
        });
        resizeObserver.observe(overlay);
    }

    setupOverlayInteractivity(
        globalCropOverlay,
        () => globalCropData,
        (data) => { globalCropData = data; },
        false
    );

    setupOverlayInteractivity(
        frameCropOverlay,
        () => {
            if (!frameData[currentFrameIndex]) { // Create if it doesn't exist
                frameData[currentFrameIndex] = { ...globalCropData };
            }
            return frameData[currentFrameIndex];
        },
        (data) => { frameData[currentFrameIndex] = data; },
        true
    );

    // Initial setup
    updateUIForFrame(0);
});
