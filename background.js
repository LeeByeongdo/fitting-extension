import {
  GoogleGenAI,
  HarmCategory,
  HarmBlockThreshold,
} from "./vendor/generative-ai.js";

// 1. Create Context Menu on Install
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "try-on-cloth",
    title: "AI로 입어보기",
    contexts: ["all"], // Changed from "image" to "all" to work on any element
  });
});

// 2. Listen for Context Menu Click
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "try-on-cloth") {
    return;
  }

  // If clicked directly on an image, use that
  if (info.srcUrl) {
    const previewUrl = chrome.runtime.getURL('fitting-preview.html') + `?imageUrl=${encodeURIComponent(info.srcUrl)}`;
    chrome.tabs.create({ url: previewUrl });
    return;
  }

  // Otherwise, inject content script to detect images
  try {
    // Inject the content script if not already injected
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content-script.js']
    });

    // Send message to content script to detect image at click position
    const response = await chrome.tabs.sendMessage(tab.id, {
      action: 'detectImage',
      x: info.x || 0,
      y: info.y || 0
    });

    if (response && response.imageUrl) {
      const previewUrl = chrome.runtime.getURL('fitting-preview.html') + `?imageUrl=${encodeURIComponent(response.imageUrl)}`;
      chrome.tabs.create({ url: previewUrl });
    } else {
      // Notify user that no image was found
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
});

// 3. Listen for messages from fitting-preview.js
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'generateFitting') {
    handleFittingGeneration(request.clothImageUrl, request.userImageData)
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

// --- Helper Functions ---

function dataUrlToGenerativePart(dataUrl) {
  const [meta, base64] = dataUrl.split(",");
  const mimeType = meta.match(/:(.*?);/)[1];
  return { inlineData: { data: base64, mimeType } };
}

async function urlToGenerativePart(url) {
  const response = await fetch(url);
  const blob = await response.blob();
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () => {
      const [meta, base64] = reader.result.split(",");
      resolve({ inlineData: { data: base64, mimeType: blob.type } });
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

