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
      You are an expert AI photo editor.
      Task: Take the person from the first image (the user) and realistically place the clothing item from the second image (the product) onto them.
      Instructions:
      1.  Preserve the user's pose and face.
      2.  Naturally fit the product clothing onto the user's body, replacing what they are currently wearing.
      3.  Maintain the original background from the user's image.
      4.  The final image should only contain the user wearing the new clothing item.
    `;

    // 5. Generate Image
    const generationConfig = {
      temperature: 0.8,
      topK: 32,
      topP: 1,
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
      generationConfig,
      safetySettings,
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
