document.addEventListener("DOMContentLoaded", () => {
  const apiKeyInput = document.getElementById("apiKey");
  const userImageInput = document.getElementById("userImage");
  const imagePreview = document.getElementById("imagePreview");
  const saveButton = document.getElementById("saveButton");
  const status = document.getElementById("status");

  // Load saved data from storage
  chrome.storage.local.get(["apiKey", "userImage"], (result) => {
    if (result.apiKey) {
      apiKeyInput.value = result.apiKey;
    }
    if (result.userImage) {
      imagePreview.src = result.userImage;
      imagePreview.style.display = "block";
    }
  });

  // Preview image before upload
  userImageInput.addEventListener("change", () => {
    const file = userImageInput.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        imagePreview.src = e.target.result;
        imagePreview.style.display = "block";
      };
      reader.readAsDataURL(file);
    }
  });

  // Save data to storage
  saveButton.addEventListener("click", () => {
    const apiKey = apiKeyInput.value;
    const file = userImageInput.files[0];

    const dataToSave = {};

    if (apiKey) {
      dataToSave.apiKey = apiKey;
    }

    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        dataToSave.userImage = e.target.result;
        saveToStorage(dataToSave);
      };
      reader.readAsDataURL(file);
    } else if (apiKey) {
      // Only save API key if no new file is selected
      saveToStorage(dataToSave);
    } else {
      status.textContent = "Nothing to save.";
      setTimeout(() => {
        status.textContent = "";
      }, 2000);
    }
  });

  function saveToStorage(data) {
    chrome.storage.local.set(data, () => {
      status.textContent = "Settings saved!";
      setTimeout(() => {
        status.textContent = "";
      }, 2000);
    });
  }
});
