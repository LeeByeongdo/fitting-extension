// Enhanced Content Script for Outfit Builder
(function() {
    // Check if already injected
    if (window.__outfitBuilderInjected) return;
    window.__outfitBuilderInjected = true;

    let outfitBuilderFrame = null;
    let isInjected = false;

    // Inject outfit builder panel
    function injectOutfitBuilder() {
        if (isInjected) return;
        isInjected = true;

        // Create iframe for outfit builder
        outfitBuilderFrame = document.createElement('iframe');
        outfitBuilderFrame.id = 'outfit-builder-frame';
        outfitBuilderFrame.src = chrome.runtime.getURL('outfit-builder.html');
        outfitBuilderFrame.style.cssText = `
            position: fixed;
            right: 0;
            top: 50%;
            transform: translateY(-50%);
            width: 380px;
            height: 600px;
            border: none;
            z-index: 999999;
            background: transparent;
            pointer-events: none;
        `;
        
        document.body.appendChild(outfitBuilderFrame);

        // Enable pointer events for interactive elements
        outfitBuilderFrame.onload = function() {
            outfitBuilderFrame.style.pointerEvents = 'auto';
        };
    }

    // Handle messages from background script
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action === 'detectImage') {
            const element = document.elementFromPoint(request.x, request.y);
            let imageUrl = null;

            if (element) {
                // Check if the element itself is an image
                if (element.tagName === 'IMG') {
                    imageUrl = element.src;
                } 
                // Check for background image
                else {
                    let currentElement = element;
                    while (currentElement && !imageUrl) {
                        const bgImage = window.getComputedStyle(currentElement).backgroundImage;
                        if (bgImage && bgImage !== 'none') {
                            const match = bgImage.match(/url\(['"]?(.+?)['"]?\)/);
                            if (match) {
                                imageUrl = match[1];
                            }
                        }
                        
                        // Also check for img children
                        const imgChild = currentElement.querySelector('img');
                        if (imgChild) {
                            imageUrl = imgChild.src;
                        }
                        
                        currentElement = currentElement.parentElement;
                    }
                }
            }

            sendResponse({ imageUrl: imageUrl });
        }

        if (request.action === 'updateOutfitBuilder') {
            // Ensure outfit builder is injected
            if (!isInjected) {
                injectOutfitBuilder();
            }

            // Send message to outfit builder iframe
            if (outfitBuilderFrame && outfitBuilderFrame.contentWindow) {
                setTimeout(() => {
                    outfitBuilderFrame.contentWindow.postMessage({
                        action: 'updateOutfit',
                        outfit: request.outfit
                    }, '*');
                }, 500); // Wait for iframe to load
            }
            
            sendResponse({ success: true });
        }

        if (request.action === 'injectOutfitBuilder') {
            injectOutfitBuilder();
            sendResponse({ success: true });
        }
    });

    // Listen for postMessage from iframe
    window.addEventListener('message', (event) => {
        // Only accept messages from our extension
        if (event.source !== outfitBuilderFrame?.contentWindow) return;

        if (event.data.action === 'tryOnOutfit') {
            // Forward to background script
            chrome.runtime.sendMessage({
                action: 'openOutfitPreview',
                outfit: event.data.outfit
            });
        }
    });

    // Auto-inject outfit builder on popular shopping sites
    const shoppingSites = [
        'amazon', 'ebay', 'etsy', 'zalando', 'asos', 'nordstrom', 
        'zara', 'hm', 'uniqlo', 'shein', 'coupang', 'gmarket', 
        '11st', 'naver', 'kakao', 'musinsa', 'wconcept', '29cm'
    ];

    const currentHost = window.location.hostname.toLowerCase();
    const isShoppingSite = shoppingSites.some(site => currentHost.includes(site));

    if (isShoppingSite) {
        // Wait for DOM to be ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', injectOutfitBuilder);
        } else {
            // Small delay to ensure page is fully loaded
            setTimeout(injectOutfitBuilder, 1000);
        }
    }
})();