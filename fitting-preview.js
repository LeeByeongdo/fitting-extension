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
    let isOutfitMode = false;
    let currentOutfit = null;

    // Image compression utilities
    async function compressImage(dataUrl, maxWidth = 800, quality = 0.7) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                
                let width = img.width;
                let height = img.height;
                
                // Calculate new dimensions maintaining aspect ratio
                if (width > maxWidth) {
                    height = (maxWidth / width) * height;
                    width = maxWidth;
                }
                
                canvas.width = width;
                canvas.height = height;
                
                // Draw and compress
                ctx.drawImage(img, 0, 0, width, height);
                
                // Convert to compressed format
                const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
                resolve(compressedDataUrl);
            };
            img.onerror = reject;
            img.src = dataUrl;
        });
    }

    // Create thumbnail for history display
    async function createThumbnail(dataUrl, size = 200) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                
                // Create square thumbnail
                canvas.width = size;
                canvas.height = size;
                
                // Calculate crop dimensions to maintain aspect ratio
                const aspectRatio = img.width / img.height;
                let srcX = 0, srcY = 0, srcWidth = img.width, srcHeight = img.height;
                
                if (aspectRatio > 1) {
                    // Landscape - crop sides
                    srcWidth = img.height;
                    srcX = (img.width - srcWidth) / 2;
                } else {
                    // Portrait - crop top/bottom
                    srcHeight = img.width;
                    srcY = (img.height - srcHeight) / 2;
                }
                
                // Draw thumbnail
                ctx.drawImage(img, srcX, srcY, srcWidth, srcHeight, 0, 0, size, size);
                
                // Convert to JPEG for smaller size
                const thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.6);
                resolve(thumbnailDataUrl);
            };
            img.onerror = reject;
            img.src = dataUrl;
        });
    }

    // Check storage quota
    async function checkStorageQuota() {
        return new Promise((resolve) => {
            chrome.storage.local.getBytesInUse(null, (bytesInUse) => {
                const maxBytes = 10 * 1024 * 1024; // 10MB
                const percentUsed = (bytesInUse / maxBytes) * 100;
                resolve({
                    bytesInUse,
                    maxBytes,
                    percentUsed,
                    bytesRemaining: maxBytes - bytesInUse
                });
            });
        });
    }

    // Clean old history items if needed
    async function cleanOldHistoryIfNeeded() {
        const quota = await checkStorageQuota();
        
        // If over 80% used, clean old items
        if (quota.percentUsed > 80) {
            const result = await chrome.storage.local.get(['fittingHistory']);
            let history = result.fittingHistory || [];
            
            // Keep only recent 10 items when cleaning
            if (history.length > 10) {
                history = history.slice(0, 10);
                await chrome.storage.local.set({ fittingHistory: history });
                console.log('Cleaned old history items to free storage');
                return true;
            }
        }
        return false;
    }

    // Get mode and data from query parameters
    const urlParams = new URLSearchParams(window.location.search);
    const mode = urlParams.get('mode');
    
    if (mode === 'outfit') {
        // Outfit mode - load multiple items and user image
        isOutfitMode = true;
        await loadOutfitMode();
    } else {
        // Single item mode - load user image separately
        clothImageUrl = urlParams.get('imageUrl');
        if (clothImageUrl) {
            loadClothImage(clothImageUrl);
        } else {
            showError('옷 이미지 URL을 찾을 수 없습니다.');
        }
        // Load user image for single item mode
        await loadUserImage();
    }

    // Load outfit for multi-item mode
    async function loadOutfitMode() {
        const { currentOutfit: outfit, userImage } = await chrome.storage.local.get(['currentOutfit', 'userImage']);
        
        if (!outfit || (!outfit.top && !outfit.bottom && !outfit.shoes && (!outfit.accessories || outfit.accessories.length === 0))) {
            showError('선택된 아이템이 없습니다.');
            return;
        }

        currentOutfit = outfit;
        
        // Load user image data for outfit mode
        if (userImage) {
            userImageData = userImage;
        }
        
        // Update UI for outfit mode
        document.querySelector('h1').textContent = 'AI 코디 완성하기';
        document.querySelector('.subtitle').textContent = '선택한 아이템들을 조합하여 코디를 완성합니다';
        
        // Replace single cloth image with outfit grid
        const previewSection = document.querySelector('.preview-section');
        previewSection.innerHTML = `
            <div class="outfit-grid">
                ${outfit.top ? `
                    <div class="outfit-item">
                        <h4>👔 상의</h4>
                        <img src="${outfit.top}" alt="상의">
                    </div>
                ` : ''}
                ${outfit.bottom ? `
                    <div class="outfit-item">
                        <h4>👖 하의</h4>
                        <img src="${outfit.bottom}" alt="하의">
                    </div>
                ` : ''}
                ${outfit.shoes ? `
                    <div class="outfit-item">
                        <h4>👟 신발</h4>
                        <img src="${outfit.shoes}" alt="신발">
                    </div>
                ` : ''}
                ${outfit.accessories && outfit.accessories.length > 0 ? `
                    <div class="outfit-item">
                        <h4>💍 액세서리</h4>
                        <div class="accessories-preview">
                            ${outfit.accessories.map(acc => `<img src="${acc}" alt="액세서리">`).join('')}
                        </div>
                    </div>
                ` : ''}
            </div>
            <div class="arrow">→</div>
            <div class="image-box">
                <h3>내 사진</h3>
                <div class="image-container">
                    <img id="userImage" src="" alt="사용자 이미지">
                    <div class="placeholder" id="userPlaceholder">
                        <span>사용자 이미지를 설정해주세요</span>
                        <button id="openSettings">설정하기</button>
                    </div>
                </div>
            </div>
        `;

        // Add outfit mode styles
        const style = document.createElement('style');
        style.textContent = `
            .outfit-grid {
                display: grid;
                grid-template-columns: repeat(2, 1fr);
                gap: 15px;
                max-width: 400px;
            }
            
            .outfit-item {
                background: white;
                border: 1px solid #e5e7eb;
                border-radius: 8px;
                padding: 10px;
            }
            
            .outfit-item h4 {
                margin: 0 0 8px 0;
                font-size: 14px;
                color: #374151;
            }
            
            .outfit-item img {
                width: 100%;
                height: 120px;
                object-fit: contain;
                background: #f9fafb;
                border-radius: 4px;
            }
            
            .accessories-preview {
                display: flex;
                gap: 5px;
            }
            
            .accessories-preview img {
                flex: 1;
                height: 120px;
                object-fit: contain;
                background: #f9fafb;
                border-radius: 4px;
            }
        `;
        document.head.appendChild(style);

        // Re-initialize user image element
        const newUserImage = document.getElementById('userImage');
        const newUserPlaceholder = document.getElementById('userPlaceholder');
        const newOpenSettingsButton = document.getElementById('openSettings');
        
        if (newOpenSettingsButton) {
            newOpenSettingsButton.addEventListener('click', () => {
                chrome.runtime.openOptionsPage();
            });
        }

        // Load user image for outfit mode
        if (userImageData) {
            newUserImage.src = userImageData;
            newUserImage.classList.add('loaded');
            newUserPlaceholder.classList.add('hidden');
            generateButton.disabled = false;
            generateButton.textContent = '코디 입어보기';
            statusMessage.textContent = '준비되었습니다. "코디 입어보기" 버튼을 클릭하세요.';
        } else {
            // User image not set
            newUserPlaceholder.classList.remove('hidden');
            generateButton.disabled = true;
            statusMessage.textContent = '사용자 이미지를 설정해주세요.';
        }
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
            let response;
            
            if (isOutfitMode) {
                // Generate outfit with multiple items
                response = await chrome.runtime.sendMessage({
                    action: 'generateOutfitFitting',
                    outfit: currentOutfit,
                    userImageData: userImageData
                });
            } else {
                // Generate single item fitting
                response = await chrome.runtime.sendMessage({
                    action: 'generateFitting',
                    clothImageUrl: clothImageUrl,
                    userImageData: userImageData
                });
            }

            if (response.success) {
                currentResultImage = response.resultImage;
                showResult(response.resultImage);
                
                // Check if history is enabled before saving
                const { historyEnabled } = await chrome.storage.local.get(['historyEnabled']);
                
                if (historyEnabled === true) {
                    // Save to history only if enabled
                    if (isOutfitMode) {
                        await saveToHistory({
                            isOutfit: true,
                            outfit: currentOutfit,
                            userImage: userImageData,
                            resultImage: response.resultImage,
                            timestamp: Date.now()
                        });
                    } else {
                        await saveToHistory({
                            isOutfit: false,
                            clothImage: clothImageUrl,
                            userImage: userImageData,
                            resultImage: response.resultImage,
                            timestamp: Date.now()
                        });
                    }
                    statusMessage.textContent = '생성 완료! (히스토리에 저장됨)';
                } else {
                    statusMessage.textContent = '생성 완료!';
                }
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
            // Check and clean storage if needed
            await cleanOldHistoryIfNeeded();
            
            // Check current storage quota
            const quotaBefore = await checkStorageQuota();
            if (quotaBefore.percentUsed > 90) {
                throw new Error('스토리지 공간이 부족합니다. 히스토리를 정리해주세요.');
            }
            
            // Convert cloth URL to data URL if needed
            let clothDataUrl = item.clothImage;
            if (item.clothImage.startsWith('http')) {
                try {
                    const response = await fetch(item.clothImage);
                    const blob = await response.blob();
                    clothDataUrl = await new Promise((resolve) => {
                        const reader = new FileReader();
                        reader.onloadend = () => resolve(reader.result);
                        reader.readAsDataURL(blob);
                    });
                } catch (err) {
                    console.warn('Could not fetch cloth image for thumbnail:', err);
                    clothDataUrl = item.clothImage; // Fallback to original
                }
            }
            
            // Create thumbnails for all images
            const clothThumbnail = await createThumbnail(clothDataUrl);
            const userThumbnail = await createThumbnail(item.userImage);
            const resultThumbnail = await createThumbnail(item.resultImage);
            
            // Compress result image for download (keep medium quality)
            const compressedResult = await compressImage(item.resultImage, 1200, 0.8);
            
            // Prepare history item with thumbnails
            const historyItem = {
                id: Date.now().toString(),
                timestamp: item.timestamp,
                // Store thumbnails for display
                clothThumbnail: clothThumbnail,
                userThumbnail: userThumbnail,
                resultThumbnail: resultThumbnail,
                // Store compressed result for download
                resultImage: compressedResult,
                // Store original cloth URL if available
                clothUrl: item.clothImage.startsWith('http') ? item.clothImage : null
            };
            
            const result = await chrome.storage.local.get(['fittingHistory']);
            let history = result.fittingHistory || [];
            
            // Add to beginning of array
            history.unshift(historyItem);
            
            // Keep only last 20 items (reduced from 50)
            if (history.length > 20) {
                history = history.slice(0, 20);
            }
            
            await chrome.storage.local.set({ fittingHistory: history });
            
            // Check storage after save
            const quotaAfter = await checkStorageQuota();
            console.log(`Storage used: ${quotaAfter.percentUsed.toFixed(1)}% (${(quotaAfter.bytesInUse / 1024 / 1024).toFixed(2)}MB / 10MB)`);
            
        } catch (error) {
            console.error('Failed to save to history:', error);
            // Show user-friendly error
            if (error.message.includes('QUOTA_BYTES')) {
                showError('스토리지 공간이 부족합니다. 설정에서 히스토리를 정리해주세요.');
            } else {
                showError('히스토리 저장 중 오류가 발생했습니다: ' + error.message);
            }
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

    // Initialize - already loaded in mode check above
    // Only need to listen for storage changes
    
    // Listen for storage changes (in case user updates their image)
    chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace === 'local' && changes.userImage) {
            if (isOutfitMode) {
                // Reload the entire outfit mode if user image changes
                loadOutfitMode();
            } else {
                loadUserImage();
            }
        }
    });
});