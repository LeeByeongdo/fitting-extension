document.addEventListener("DOMContentLoaded", () => {
  // Tab Elements
  const tabButtons = document.querySelectorAll('.tab-button');
  const tabContents = document.querySelectorAll('.tab-content');
  
  // Settings Elements
  const apiKeyInput = document.getElementById("apiKey");
  const userImageInput = document.getElementById("userImage");
  const imagePreview = document.getElementById("imagePreview");
  const saveButton = document.getElementById("saveButton");
  const status = document.getElementById("status");
  
  // History Elements
  const historyGrid = document.getElementById('historyGrid');
  const clearHistoryButton = document.getElementById('clearHistoryButton');
  
  // Modal Elements
  const modal = document.getElementById('historyModal');
  const modalClose = document.querySelector('.modal-close');
  const modalClothImage = document.getElementById('modalClothImage');
  const modalUserImage = document.getElementById('modalUserImage');
  const modalResultImage = document.getElementById('modalResultImage');
  const modalDownload = document.getElementById('modalDownload');
  const modalDelete = document.getElementById('modalDelete');
  
  let currentHistoryItem = null;

  // Tab Switching
  tabButtons.forEach(button => {
    button.addEventListener('click', () => {
      const targetTab = button.dataset.tab;
      
      // Update button states
      tabButtons.forEach(btn => btn.classList.remove('active'));
      button.classList.add('active');
      
      // Update content visibility
      tabContents.forEach(content => content.classList.remove('active'));
      document.getElementById(`${targetTab}-tab`).classList.add('active');
      
      // Load history when switching to history tab
      if (targetTab === 'history') {
        loadHistory();
      }
    });
  });

  // Settings Tab Functions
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
      status.textContent = "저장할 내용이 없습니다.";
      setTimeout(() => {
        status.textContent = "";
      }, 2000);
    }
  });

  function saveToStorage(data) {
    chrome.storage.local.set(data, () => {
      status.textContent = "설정이 저장되었습니다!";
      setTimeout(() => {
        status.textContent = "";
      }, 2000);
    });
  }

  // History Tab Functions
  function loadHistory() {
    chrome.storage.local.get(['fittingHistory'], (result) => {
      const history = result.fittingHistory || [];
      
      if (history.length === 0) {
        historyGrid.innerHTML = `
          <div class="empty-state">
            <p>아직 생성된 피팅 이미지가 없습니다</p>
            <p class="empty-hint">웹사이트에서 옷 이미지를 우클릭하고 "AI로 입어보기"를 선택하세요</p>
          </div>
        `;
      } else {
        historyGrid.innerHTML = '';
        history.forEach(item => {
          const historyItem = createHistoryItem(item);
          historyGrid.appendChild(historyItem);
        });
      }
    });
  }

  function createHistoryItem(item) {
    const div = document.createElement('div');
    div.className = 'history-item';
    div.dataset.id = item.id;
    
    const img = document.createElement('img');
    img.src = item.resultImage;
    img.alt = 'Fitting Result';
    
    const date = document.createElement('div');
    date.className = 'history-date';
    date.textContent = formatDate(item.timestamp);
    
    div.appendChild(img);
    div.appendChild(date);
    
    div.addEventListener('click', () => showHistoryDetail(item));
    
    return div;
  }

  function formatDate(timestamp) {
    const date = new Date(timestamp);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `${month}/${day} ${hours}:${minutes}`;
  }

  function showHistoryDetail(item) {
    currentHistoryItem = item;
    modalClothImage.src = item.clothImage;
    modalUserImage.src = item.userImage;
    modalResultImage.src = item.resultImage;
    modal.classList.add('show');
  }

  // Clear History
  clearHistoryButton.addEventListener('click', () => {
    if (confirm('모든 히스토리를 삭제하시겠습니까?')) {
      chrome.storage.local.set({ fittingHistory: [] }, () => {
        loadHistory();
      });
    }
  });

  // Modal Functions
  modalClose.addEventListener('click', () => {
    modal.classList.remove('show');
    currentHistoryItem = null;
  });

  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.classList.remove('show');
      currentHistoryItem = null;
    }
  });

  modalDownload.addEventListener('click', () => {
    if (currentHistoryItem) {
      const link = document.createElement('a');
      link.download = `fitting_${currentHistoryItem.id}.png`;
      link.href = currentHistoryItem.resultImage;
      link.click();
    }
  });

  modalDelete.addEventListener('click', () => {
    if (currentHistoryItem && confirm('이 항목을 삭제하시겠습니까?')) {
      chrome.storage.local.get(['fittingHistory'], (result) => {
        let history = result.fittingHistory || [];
        history = history.filter(item => item.id !== currentHistoryItem.id);
        chrome.storage.local.set({ fittingHistory: history }, () => {
          modal.classList.remove('show');
          currentHistoryItem = null;
          loadHistory();
        });
      });
    }
  });

  // Initial load
  if (document.querySelector('.tab-button.active').dataset.tab === 'history') {
    loadHistory();
  }
});
