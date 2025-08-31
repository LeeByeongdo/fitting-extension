document.addEventListener('DOMContentLoaded', async () => {
    // Elements
    const clothImage = document.getElementById('clothImage');
    const userImage = document.getElementById('userImage');
    const clothPlaceholder = document.getElementById('clothPlaceholder');
    const userPlaceholder = document.getElementById('userPlaceholder');
    const generateButton = document.getElementById('generateButton');
    const loadingSpinner = document.getElementById('loadingSpinner');
    const statusMessage = document.getElementById('statusMessage');
    const resultSection = document.getElementById('resultSection');
    const resultImage = document.getElementById('resultImage');
    const errorSection = document.getElementById('errorSection');
    const errorMessage = document.getElementById('errorMessage');
    const openSettingsButton = document.getElementById('openSettings');
    const downloadButton = document.getElementById('downloadButton');
    const newTryButton = document.getElementById('newTryButton');
    const retryButton = document.getElementById('retryButton');

    let clothImageUrl = null;
    let userImageData = null;
    let currentResultImage = null;

    // Get cloth image URL from query parameter
    const urlParams = new URLSearchParams(window.location.search);
    clothImageUrl = urlParams.get('imageUrl');

    if (clothImageUrl) {
        loadClothImage(clothImageUrl);
    } else {
        showError('옷 이미지 URL을 찾을 수 없습니다.');
    }

    // Load user image from storage
    async function loadUserImage() {
        const result = await chrome.storage.local.get(['userImage']);
        if (result.userImage) {
            userImageData = result.userImage;
            userImage.src = userImageData;
            userImage.classList.add('loaded');
            userPlaceholder.classList.add('hidden');
            checkReadyState();
        } else {
            userPlaceholder.classList.remove('hidden');
        }
    }

    // Load cloth image
    function loadClothImage(url) {
        clothImage.onload = () => {
            clothImage.classList.add('loaded');
            clothPlaceholder.classList.add('hidden');
            checkReadyState();
        };
        clothImage.onerror = () => {
            showError('옷 이미지를 로드할 수 없습니다.');
        };
        clothImage.src = url;
    }

    // Check if both images are ready
    function checkReadyState() {
        if (clothImage.classList.contains('loaded') && userImage.classList.contains('loaded')) {
            generateButton.disabled = false;
            statusMessage.textContent = '준비되었습니다. "입어보기" 버튼을 클릭하세요.';
        }
    }

    // Generate fitting image
    generateButton.addEventListener('click', async () => {
        generateButton.disabled = true;
        generateButton.classList.add('loading');
        statusMessage.textContent = 'AI가 이미지를 생성하고 있습니다...';
        hideResults();

        try {
            // Send message to background script
            const response = await chrome.runtime.sendMessage({
                action: 'generateFitting',
                clothImageUrl: clothImageUrl,
                userImageData: userImageData
            });

            if (response.success) {
                currentResultImage = response.resultImage;
                showResult(response.resultImage);
                
                // Save to history
                await saveToHistory({
                    clothImage: clothImageUrl,
                    userImage: userImageData,
                    resultImage: response.resultImage,
                    timestamp: Date.now()
                });
                
                statusMessage.textContent = '생성 완료!';
            } else {
                throw new Error(response.error || '이미지 생성에 실패했습니다.');
            }
        } catch (error) {
            console.error('Generation error:', error);
            showError(error.message || '이미지 생성 중 오류가 발생했습니다.');
        } finally {
            generateButton.disabled = false;
            generateButton.classList.remove('loading');
        }
    });

    // Show result
    function showResult(imageData) {
        resultImage.src = imageData;
        resultSection.classList.add('show');
        errorSection.classList.remove('show');
    }

    // Show error
    function showError(message) {
        errorMessage.textContent = message;
        errorSection.classList.add('show');
        resultSection.classList.remove('show');
    }

    // Hide results
    function hideResults() {
        resultSection.classList.remove('show');
        errorSection.classList.remove('show');
    }

    // Save to history
    async function saveToHistory(item) {
        try {
            const result = await chrome.storage.local.get(['fittingHistory']);
            let history = result.fittingHistory || [];
            
            // Add unique ID
            item.id = Date.now().toString();
            
            // Add to beginning of array
            history.unshift(item);
            
            // Keep only last 50 items
            if (history.length > 50) {
                history = history.slice(0, 50);
            }
            
            await chrome.storage.local.set({ fittingHistory: history });
        } catch (error) {
            console.error('Failed to save to history:', error);
        }
    }

    // Download result
    downloadButton.addEventListener('click', () => {
        if (currentResultImage) {
            const link = document.createElement('a');
            link.download = `fitting_${Date.now()}.png`;
            link.href = currentResultImage;
            link.click();
        }
    });

    // New try
    newTryButton.addEventListener('click', () => {
        window.location.reload();
    });

    // Retry on error
    retryButton.addEventListener('click', () => {
        hideResults();
        generateButton.click();
    });

    // Open settings
    openSettingsButton.addEventListener('click', () => {
        chrome.runtime.openOptionsPage();
    });

    // Initialize
    await loadUserImage();

    // Listen for storage changes (in case user updates their image)
    chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace === 'local' && changes.userImage) {
            loadUserImage();
        }
    });
});