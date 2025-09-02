import {
  GoogleGenAI,
  HarmCategory,
  HarmBlockThreshold,
} from "./vendor/generative-ai.js";

// 1. Create Context Menu on Install
chrome.runtime.onInstalled.addListener(() => {
  // Create parent menu
  chrome.contextMenus.create({
    id: "outfit-parent",
    title: "코디에 추가하기",
    contexts: ["all"],
  });

  // Create category submenus
  chrome.contextMenus.create({
    id: "add-as-top",
    parentId: "outfit-parent",
    title: "👔 상의로 추가",
    contexts: ["all"],
  });

  chrome.contextMenus.create({
    id: "add-as-bottom",
    parentId: "outfit-parent",
    title: "👖 하의로 추가",
    contexts: ["all"],
  });

  chrome.contextMenus.create({
    id: "add-as-shoes",
    parentId: "outfit-parent",
    title: "👟 신발로 추가",
    contexts: ["all"],
  });

  chrome.contextMenus.create({
    id: "add-as-accessory",
    parentId: "outfit-parent",
    title: "💍 액세서리로 추가",
    contexts: ["all"],
  });

  // Separator
  chrome.contextMenus.create({
    id: "separator",
    type: "separator",
    contexts: ["all"],
  });

  // Quick try-on for single item (legacy)
  chrome.contextMenus.create({
    id: "try-on-single",
    title: "AI로 바로 입어보기 (단일 아이템)",
    contexts: ["all"],
  });
});

// 2. Listen for Context Menu Click
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  // Handle outfit category selections
  const categoryMap = {
    'add-as-top': 'top',
    'add-as-bottom': 'bottom',
    'add-as-shoes': 'shoes',
    'add-as-accessory': 'accessories'
  };

  if (categoryMap[info.menuItemId]) {
    const category = categoryMap[info.menuItemId];
    
    // Get image URL
    let imageUrl = info.srcUrl;
    
    if (!imageUrl) {
      // Try to detect image at click position
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content-script.js']
        });

        const response = await chrome.tabs.sendMessage(tab.id, {
          action: 'detectImage',
          x: info.x || 0,
          y: info.y || 0
        });

        if (response && response.imageUrl) {
          imageUrl = response.imageUrl;
        }
      } catch (error) {
        console.error('Error detecting image:', error);
      }
    }

    if (imageUrl) {
      // Add to outfit
      await addToOutfit(category, imageUrl, tab.id);
    } else {
      chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          alert('이미지를 찾을 수 없습니다. 상품 이미지를 직접 클릭해 주세요.');
        }
      });
    }
    return;
  }

  // Handle single item try-on (legacy)
  if (info.menuItemId === 'try-on-single') {
    if (info.srcUrl) {
      const previewUrl = chrome.runtime.getURL('fitting-preview.html') + `?imageUrl=${encodeURIComponent(info.srcUrl)}`;
      chrome.tabs.create({ url: previewUrl });
      return;
    }

    // Otherwise, inject content script to detect images
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content-script.js']
      });

      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'detectImage',
        x: info.x || 0,
        y: info.y || 0
      });

      if (response && response.imageUrl) {
        const previewUrl = chrome.runtime.getURL('fitting-preview.html') + `?imageUrl=${encodeURIComponent(response.imageUrl)}`;
        chrome.tabs.create({ url: previewUrl });
      } else {
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            alert('이미지를 찾을 수 없습니다. 상품 이미지를 직접 클릭해 주세요.');
          }
        });
      }
    } catch (error) {
      console.error('Error detecting image:', error);
    }
  }
});

// Function to add item to outfit
async function addToOutfit(category, imageUrl, tabId) {
  // Get current outfit from storage
  const { currentOutfit } = await chrome.storage.local.get(['currentOutfit']);
  const outfit = currentOutfit || {
    top: null,
    bottom: null,
    shoes: null,
    accessories: []
  };

  // Add item to outfit
  if (category === 'accessories') {
    if (!outfit.accessories) outfit.accessories = [];
    if (outfit.accessories.length < 3) {
      outfit.accessories.push(imageUrl);
    } else {
      chrome.scripting.executeScript({
        target: { tabId: tabId },
        func: () => {
          alert('액세서리는 최대 3개까지 추가할 수 있습니다.');
        }
      });
      return;
    }
  } else {
    outfit[category] = imageUrl;
  }

  // Save outfit to storage
  await chrome.storage.local.set({ currentOutfit: outfit });

  // Send message to content script to update outfit builder
  try {
    await chrome.tabs.sendMessage(tabId, {
      action: 'updateOutfitBuilder',
      outfit: outfit
    });
  } catch (error) {
    // Content script might not be injected yet
    console.log('Outfit builder not yet injected');
  }

  // Show notification
  const categoryNames = {
    'top': '상의',
    'bottom': '하의',
    'shoes': '신발',
    'accessories': '액세서리'
  };
  
  chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: (categoryName) => {
      const notification = document.createElement('div');
      notification.textContent = `${categoryName}가 코디에 추가되었습니다`;
      notification.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        padding: 12px 20px;
        border-radius: 8px;
        font-size: 14px;
        z-index: 999999;
        animation: slideInRight 0.3s ease;
      `;
      
      const style = document.createElement('style');
      style.textContent = `
        @keyframes slideInRight {
          from {
            opacity: 0;
            transform: translateX(20px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
      `;
      document.head.appendChild(style);
      document.body.appendChild(notification);
      
      setTimeout(() => {
        notification.style.animation = 'slideOutRight 0.3s ease';
        setTimeout(() => notification.remove(), 300);
      }, 3000);
    },
    args: [categoryNames[category]]
  });
}

// 3. Listen for messages from fitting-preview.js
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'generateFitting') {
    handleFittingGeneration(request.clothImageUrl, request.userImageData)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Will respond asynchronously
  }
  
  if (request.action === 'generateOutfitFitting') {
    handleOutfitGeneration(request.outfit, request.userImageData)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Will respond asynchronously
  }
});

// 4. Handle fitting image generation
async function handleFittingGeneration(clothImageUrl, userImageData) {
  try {
    // Get API key from storage
    const { apiKey } = await chrome.storage.local.get(['apiKey']);
    
    if (!apiKey) {
      throw new Error('Gemini API 키가 설정되지 않았습니다. 확장 프로그램 설정에서 API 키를 입력해주세요.');
    }

    // Initialize Model
    const genAI = new GoogleGenAI({ apiKey });

    // Prepare Images and Prompt
    const userImagePart = dataUrlToGenerativePart(userImageData);
    const productImagePart = await urlToGenerativePart(clothImageUrl);

    const prompt = `
      You are an expert AI virtual fitting specialist with deep understanding of fashion, body physics, and photorealistic image composition.
      
      TASK: Create a photorealistic image of the person from IMAGE 1 wearing the clothing item from IMAGE 2.
      
      CRITICAL REQUIREMENTS:
      1. IDENTITY PRESERVATION:
         - Keep the exact same face, facial features, and facial expression from IMAGE 1
         - Maintain the person's original hairstyle, skin tone, and body proportions
         - Preserve the person's original pose and body position exactly
      
      2. CLOTHING TRANSFER:
         - Extract ONLY the clothing item from IMAGE 2 (ignore mannequin/model)
         - Accurately preserve the clothing's color, pattern, texture, luminosity, and design details
         - Maintain the clothing's brand logos, prints, or distinctive features if present
      
      3. REALISTIC FITTING:
         - Adapt the clothing to match the person's body shape and size naturally
         - Ensure proper draping, wrinkles, and fabric physics based on the pose
         - Account for gravity and how the fabric would naturally fall on the body
         - Match the lighting and shadows to the original person's image
         - Blend clothing edges seamlessly with visible body parts (neck, arms, etc.)
      
      4. CONTEXT PRESERVATION:
         - Keep the entire original background from IMAGE 1 unchanged
         - Maintain the original lighting conditions and color grading
         - Preserve any accessories not being replaced (watches, jewelry, etc.)
      
      5. OUTPUT QUALITY:
         - Generate a single, coherent, photorealistic image
         - Ensure no artifacts, distortions, or unnatural elements
         - The result should look like a real photograph, not edited
      
      IMPORTANT: Focus on making the clothing fit as naturally as if the person actually wore it for the photo.
    `;

    // Generate Image
    const generationConfig = {
      temperature: 0.7,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 8192,
    };

    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash-image-preview",
      contents: [
        { parts: [{ text: prompt }, userImagePart, productImagePart] },
      ],
      config: {
        generationConfig,
      },
    });

    if (result.candidates && result.candidates.length > 0) {
      const candidate = result.candidates[0];
      const imagePart = candidate.content.parts.find((part) => part.inlineData);

      if (imagePart) {
        const base64Data = imagePart.inlineData.data;
        const mimeType = imagePart.inlineData.mimeType;
        const generatedImageSrc = `data:${mimeType};base64,${base64Data}`;
        
        return { success: true, resultImage: generatedImageSrc };
      } else {
        throw new Error('생성된 이미지를 찾을 수 없습니다.');
      }
    } else {
      if (result.promptFeedback && result.promptFeedback.blockReason) {
        throw new Error(`생성이 차단되었습니다: ${result.promptFeedback.blockReason}`);
      }
      throw new Error('이미지 생성에 실패했습니다.');
    }
  } catch (error) {
    console.error('AI Image Generation Error:', error);
    throw error;
  }
}

// 5. Handle multi-item outfit generation
async function handleOutfitGeneration(outfit, userImageData) {
  try {
    // Get API key from storage
    const { apiKey } = await chrome.storage.local.get(['apiKey']);
    
    if (!apiKey) {
      throw new Error('Gemini API 키가 설정되지 않았습니다. 확장 프로그램 설정에서 API 키를 입력해주세요.');
    }

    // Initialize Model
    const genAI = new GoogleGenAI({ apiKey });

    // Prepare Images
    const userImagePart = dataUrlToGenerativePart(userImageData);
    const imageParts = [userImagePart];
    
    // Collect all clothing items
    const clothingDescriptions = [];
    
    if (outfit.top) {
      const topPart = await urlToGenerativePart(outfit.top);
      imageParts.push(topPart);
      clothingDescriptions.push('top/shirt from IMAGE 2');
    }
    
    if (outfit.bottom) {
      const bottomPart = await urlToGenerativePart(outfit.bottom);
      imageParts.push(bottomPart);
      clothingDescriptions.push(`pants/skirt from IMAGE ${imageParts.length}`);
    }
    
    if (outfit.shoes) {
      const shoesPart = await urlToGenerativePart(outfit.shoes);
      imageParts.push(shoesPart);
      clothingDescriptions.push(`shoes from IMAGE ${imageParts.length}`);
    }
    
    if (outfit.accessories && outfit.accessories.length > 0) {
      for (let i = 0; i < outfit.accessories.length; i++) {
        const accessoryPart = await urlToGenerativePart(outfit.accessories[i]);
        imageParts.push(accessoryPart);
        clothingDescriptions.push(`accessory from IMAGE ${imageParts.length}`);
      }
    }

    const prompt = `
      You are an expert AI virtual fitting and fashion coordination specialist with deep understanding of outfit composition, layering, and photorealistic image generation.
      
      TASK: Create a photorealistic image of the person from IMAGE 1 wearing ALL the clothing items from the subsequent images as a complete, coordinated outfit.
      
      CLOTHING ITEMS TO COMBINE:
      ${clothingDescriptions.join('\n      ')}
      
      CRITICAL REQUIREMENTS:
      
      1. IDENTITY PRESERVATION:
         - Keep the exact same face, facial features, and facial expression from IMAGE 1
         - Maintain the person's original hairstyle, skin tone, and body proportions
         - Preserve the person's original pose and body position exactly
      
      2. COMPLETE OUTFIT ASSEMBLY:
         - Extract and combine ALL provided clothing items into one cohesive outfit
         - Ensure proper layering (e.g., top over bottom, socks under shoes)
         - Maintain each item's original color, pattern, texture, and design details
         - Position accessories appropriately (bags on shoulder/hand, belts at waist, etc.)
      
      3. REALISTIC COORDINATION:
         - Ensure all items work together as a natural, coordinated outfit
         - Apply proper fabric physics for each item based on the pose
         - Create realistic interactions between layers (tucked in, overlapping, etc.)
         - Maintain proper proportions between all clothing items
      
      4. NATURAL FITTING:
         - Adapt each item to the person's body shape naturally
         - Ensure no floating or disconnected items
         - Create proper shadows and lighting consistency across all items
         - Blend all edges seamlessly with body parts and other clothing
      
      5. CONTEXT PRESERVATION:
         - Keep the entire original background from IMAGE 1 unchanged
         - Maintain original lighting conditions and color grading
         - Ensure outfit colors look natural in the original lighting
      
      6. OUTPUT QUALITY:
         - Generate a single, coherent, photorealistic image
         - The complete outfit should look like it was originally photographed
         - No artifacts, distortions, or unnatural elements
         - Professional fashion photography quality
      
      IMPORTANT: The person should appear to be naturally wearing ALL provided items as a complete, styled outfit, not individual pieces.
    `;

    // Generate Image
    const generationConfig = {
      temperature: 0.7,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 8192,
    };

    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash-image-preview",
      contents: [
        { parts: [{ text: prompt }, ...imageParts] },
      ],
      config: {
        generationConfig,
      },
    });

    if (result.candidates && result.candidates.length > 0) {
      const candidate = result.candidates[0];
      const imagePart = candidate.content.parts.find((part) => part.inlineData);

      if (imagePart) {
        const base64Data = imagePart.inlineData.data;
        const mimeType = imagePart.inlineData.mimeType;
        const generatedImageSrc = `data:${mimeType};base64,${base64Data}`;
        
        return { success: true, resultImage: generatedImageSrc };
      } else {
        throw new Error('생성된 이미지를 찾을 수 없습니다.');
      }
    } else {
      if (result.promptFeedback && result.promptFeedback.blockReason) {
        throw new Error(`생성이 차단되었습니다: ${result.promptFeedback.blockReason}`);
      }
      throw new Error('이미지 생성에 실패했습니다.');
    }
  } catch (error) {
    console.error('AI Outfit Generation Error:', error);
    throw error;
  }
}

// --- Helper Functions ---

// Fix incorrect MIME types
function fixMimeType(mimeType) {
  // Fix common MIME type issues
  if (mimeType === 'image/jpg') {
    return 'image/jpeg';
  }
  // Ensure proper MIME types for common image formats
  const mimeTypeMap = {
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'gif': 'image/gif',
    'webp': 'image/webp',
    'bmp': 'image/bmp'
  };
  
  // If mimeType looks like an extension (no slash), convert it
  if (!mimeType.includes('/')) {
    const normalized = mimeType.toLowerCase().replace('.', '');
    return mimeTypeMap[normalized] || 'image/jpeg'; // Default to jpeg if unknown
  }
  
  return mimeType;
}

function dataUrlToGenerativePart(dataUrl) {
  const [meta, base64] = dataUrl.split(",");
  let mimeType = meta.match(/:(.*?);/)[1];
  mimeType = fixMimeType(mimeType);
  return { inlineData: { data: base64, mimeType } };
}

async function urlToGenerativePart(url) {
  const response = await fetch(url);
  const blob = await response.blob();
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () => {
      const [, base64] = reader.result.split(",");
      let mimeType = blob.type || 'image/jpeg'; // Default to jpeg if no type
      mimeType = fixMimeType(mimeType);
      resolve({ inlineData: { data: base64, mimeType } });
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

