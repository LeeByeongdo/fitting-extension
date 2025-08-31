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
    contexts: ["image"],
  });
});

// 2. Listen for Context Menu Click
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "try-on-cloth") {
    return;
  }

  const { apiKey, userImage } = await chrome.storage.local.get([
    "apiKey",
    "userImage",
  ]);

  if (!apiKey) {
    console.error("Gemini API Key not found.");
    // Optional: Notify user to set the API key in the popup
    return;
  }
  if (!userImage) {
    console.error("User image not found.");
    // Optional: Notify user to upload an image in the popup
    return;
  }

  const targetImageSrc = info.srcUrl;

  // Show a temporary "loading" state on the image
  await injectScript(tab.id, showLoadingState, [targetImageSrc]);

  try {
    // 3. Initialize Model
    const genAI = new GoogleGenAI({ apiKey });

    // 4. Prepare Images and Prompt
    const userImagePart = dataUrlToGenerativePart(userImage);
    const productImagePart = await urlToGenerativePart(targetImageSrc);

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
         - Accurately preserve the clothing's color, pattern, texture, and design details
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

    // 5. Generate Image
    const generationConfig = {
      temperature: 0.7,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 8192,
    };

    const safetySettings = [
      {
        category: HarmCategory.HARM_CATEGORY_HARASSMENT,
        threshold: HarmBlockThreshold.BLOCK_NONE,
      },
      {
        category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
        threshold: HarmBlockThreshold.BLOCK_NONE,
      },
      {
        category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
        threshold: HarmBlockThreshold.BLOCK_NONE,
      },
      {
        category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
        threshold: HarmBlockThreshold.BLOCK_NONE,
      },
    ];

    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash-image-preview",
      contents: [
        { parts: [{ text: prompt }, userImagePart, productImagePart] },
      ],
      config: {
        generationConfig,
        // safetySettings,
      },
    });

    if (result.candidates && result.candidates.length > 0) {
      const candidate = result.candidates[0];
      const imagePart = candidate.content.parts.find((part) => part.inlineData);

      if (imagePart) {
        const base64Data = imagePart.inlineData.data;
        const mimeType = imagePart.inlineData.mimeType;
        const generatedImageSrc = `data:${mimeType};base64,${base64Data}`;

        // 6. Replace Image on Page
        await injectScript(tab.id, replaceImage, [
          targetImageSrc,
          generatedImageSrc,
        ]);
      } else {
        console.error(
          "No image part found in the response.",
          candidate.content.parts,
        );
        await injectScript(tab.id, removeLoadingState, [targetImageSrc]);
      }
    } else {
      console.error(
        "Image generation failed. No candidates in response.",
        result,
      );
      if (result.promptFeedback && result.promptFeedback.blockReason) {
        console.error("Blocked due to:", result.promptFeedback.blockReason);
      }
      await injectScript(tab.id, removeLoadingState, [targetImageSrc]);
    }
  } catch (error) {
    console.error("AI Image Generation Error:", error);
    // Remove loading state on error
    await injectScript(tab.id, removeLoadingState, [targetImageSrc]);
  }
});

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

async function injectScript(tabId, func, args) {
  return chrome.scripting.executeScript({
    target: { tabId },
    func,
    args,
  });
}

// --- In-Page Functions (to be injected) ---

function showLoadingState(src) {
  const img = Array.from(document.images).find((img) => img.src === src);
  if (img) {
    img.style.opacity = "0.5";
    img.style.filter = "blur(5px)";
  }
}

function removeLoadingState(src) {
  const img = Array.from(document.images).find((img) => img.src === src);
  if (img) {
    img.style.opacity = "1";
    img.style.filter = "none";
  }
}

function replaceImage(originalSrc, newSrc) {
  const img = Array.from(document.images).find(
    (img) => img.src === originalSrc,
  );
  if (img) {
    img.src = newSrc;
    img.style.opacity = "1";
    img.style.filter = "none";
    // Handle cases where the image is part of a <picture> element or has a srcset
    if (img.srcset) img.srcset = newSrc;
  }
}
