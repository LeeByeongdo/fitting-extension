// Content script for intelligent image detection
// This script finds images even when they're covered by overlay elements

// Store the last right-clicked position
let lastRightClickX = 0;
let lastRightClickY = 0;

// Track right-click position
document.addEventListener('contextmenu', (e) => {
  lastRightClickX = e.clientX;
  lastRightClickY = e.clientY;
}, true);

// Listen for messages from background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'detectImage') {
    const imageUrl = detectImageAtPosition(request.x || lastRightClickX, request.y || lastRightClickY);
    sendResponse({ imageUrl: imageUrl });
  }
  return true; // Will respond asynchronously
});

// Main image detection function
function detectImageAtPosition(x, y) {
  // Get element at click position
  const element = document.elementFromPoint(x, y);
  
  if (!element) {
    return null;
  }

  // Try multiple detection strategies
  let imageUrl = null;

  // Strategy 1: Direct img element
  if (element.tagName === 'IMG' && element.src) {
    return element.src;
  }

  // Strategy 2: Background image on clicked element
  imageUrl = getBackgroundImage(element);
  if (imageUrl) {
    return imageUrl;
  }

  // Strategy 3: Find img elements within clicked element
  const childImg = element.querySelector('img');
  if (childImg && childImg.src) {
    return childImg.src;
  }

  // Strategy 4: Search parent elements for images
  let parent = element.parentElement;
  let depth = 0;
  while (parent && depth < 5) { // Limit search depth
    // Check for background image
    imageUrl = getBackgroundImage(parent);
    if (imageUrl) {
      return imageUrl;
    }

    // Check for img child
    const img = parent.querySelector('img');
    if (img && img.src) {
      return img.src;
    }

    parent = parent.parentElement;
    depth++;
  }

  // Strategy 5: Find nearest image element
  const nearestImage = findNearestImage(x, y, 100); // 100px radius
  if (nearestImage) {
    return nearestImage;
  }

  // Strategy 6: Check for picture element with source
  const picture = element.closest('picture');
  if (picture) {
    const source = picture.querySelector('source');
    if (source && source.srcset) {
      // Extract first URL from srcset
      const firstUrl = source.srcset.split(',')[0].trim().split(' ')[0];
      if (firstUrl) {
        return resolveUrl(firstUrl);
      }
    }
  }

  // Strategy 7: Check for lazy-loaded images
  const lazyImageUrl = checkLazyLoadedImage(element);
  if (lazyImageUrl) {
    return lazyImageUrl;
  }

  return null;
}

// Helper function to extract background image URL
function getBackgroundImage(element) {
  const style = window.getComputedStyle(element);
  const backgroundImage = style.backgroundImage;
  
  if (backgroundImage && backgroundImage !== 'none') {
    // Extract URL from background-image CSS property
    const match = backgroundImage.match(/url\(['"]?([^'"]+)['"]?\)/);
    if (match && match[1]) {
      return resolveUrl(match[1]);
    }
  }
  
  return null;
}

// Helper function to find nearest image within radius
function findNearestImage(x, y, radius) {
  const images = document.querySelectorAll('img');
  let nearestImage = null;
  let minDistance = radius;

  images.forEach(img => {
    if (!img.src) return;
    
    const rect = img.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    
    const distance = Math.sqrt(Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2));
    
    if (distance < minDistance) {
      minDistance = distance;
      nearestImage = img.src;
    }
  });

  return nearestImage;
}

// Helper function to check for lazy-loaded images
function checkLazyLoadedImage(element) {
  // Common lazy-loading attributes
  const lazyAttributes = [
    'data-src',
    'data-lazy',
    'data-original',
    'data-srcset',
    'data-lazy-src',
    'data-image'
  ];

  // Check element itself
  for (const attr of lazyAttributes) {
    if (element.hasAttribute(attr)) {
      const value = element.getAttribute(attr);
      if (value && (value.startsWith('http') || value.startsWith('/') || value.startsWith('data:'))) {
        return resolveUrl(value);
      }
    }
  }

  // Check child img elements
  const img = element.querySelector('img');
  if (img) {
    for (const attr of lazyAttributes) {
      if (img.hasAttribute(attr)) {
        const value = img.getAttribute(attr);
        if (value && (value.startsWith('http') || value.startsWith('/') || value.startsWith('data:'))) {
          return resolveUrl(value);
        }
      }
    }
  }

  return null;
}

// Helper function to resolve relative URLs to absolute
function resolveUrl(url) {
  if (url.startsWith('http') || url.startsWith('data:')) {
    return url;
  }
  
  // Create a temporary anchor element to resolve the URL
  const a = document.createElement('a');
  a.href = url;
  return a.href;
}

// Optional: Add visual feedback when hovering over images
let highlightedElement = null;

function addImageHighlight() {
  document.addEventListener('mouseover', (e) => {
    const target = e.target;
    
    // Check if hovering over an element with an image
    let hasImage = false;
    
    if (target.tagName === 'IMG') {
      hasImage = true;
    } else if (getBackgroundImage(target)) {
      hasImage = true;
    } else if (target.querySelector('img')) {
      hasImage = true;
    }
    
    if (hasImage) {
      // Remove previous highlight
      if (highlightedElement) {
        highlightedElement.style.outline = '';
      }
      
      // Add highlight to current element
      target.style.outline = '2px solid #4285f4';
      highlightedElement = target;
    }
  });

  document.addEventListener('mouseout', () => {
    if (highlightedElement) {
      highlightedElement.style.outline = '';
      highlightedElement = null;
    }
  });
}

// Enable visual feedback (optional - can be toggled via settings)
// addImageHighlight();