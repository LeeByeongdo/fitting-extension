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
  const historyToggle = document.getElementById('historyToggle');
  const historyStatus = document.getElementById('historyStatus');
  
  // History Elements
  const historyGrid = document.getElementById('historyGrid');
  const clearHistoryButton = document.getElementById('clearHistoryButton');
  
  // Outfit Elements
  const topSlot = document.getElementById('top-slot');
  const bottomSlot = document.getElementById('bottom-slot');
  const shoesSlot = document.getElementById('shoes-slot');
  const accessoriesSlot = document.getElementById('accessories-slot');
  const clearOutfitButton = document.getElementById('clearOutfitButton');
  const tryOnOutfitButton = document.getElementById('tryOnOutfitButton');
  
  // Modal Elements
  const modal = document.getElementById('historyModal');
  const modalClose = document.querySelector('.modal-close');
  const modalClothImage = document.getElementById('modalClothImage');
  const modalUserImage = document.getElementById('modalUserImage');
  const modalResultImage = document.getElementById('modalResultImage');
  const modalDownload = document.getElementById('modalDownload');
  const modalDelete = document.getElementById('modalDelete');
  
  let currentHistoryItem = null;
  let currentOutfit = null;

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
      
      // Load content when switching tabs
      if (targetTab === 'history') {
        loadHistory();
      } else if (targetTab === 'outfit') {
        loadOutfit();
      }
    });
  });

  // Settings Tab Functions
  // Load saved data from storage
  function loadSettings() {
    chrome.storage.local.get(["apiKey", "userImage", "historyEnabled"], (result) => {
      if (result.apiKey) {
        apiKeyInput.value = result.apiKey;
      }
      if (result.userImage) {
        imagePreview.src = result.userImage;
        imagePreview.style.display = "block";
      }
      // Load history toggle state (default: false)
      const isEnabled = result.historyEnabled === true;
      historyToggle.checked = isEnabled;
      updateHistoryToggleUI(isEnabled);
    });
  }
  
  // Load settings on startup
  loadSettings();

  // Handle history toggle change
  historyToggle.addEventListener('change', () => {
    const isEnabled = historyToggle.checked;
    updateHistoryToggleUI(isEnabled);
  });

  // Update history toggle UI
  function updateHistoryToggleUI(isEnabled) {
    historyStatus.textContent = isEnabled ? '활성' : '비활성';
    historyStatus.style.color = isEnabled ? '#4caf50' : '#999';
  }

  // Preview image before upload
  userImageInput.addEventListener("change", () => {
    const file = userImageInput.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        let dataUrl = e.target.result;
        // Fix MIME type if it's image/jpg
        dataUrl = dataUrl.replace('data:image/jpg;', 'data:image/jpeg;');
        imagePreview.src = dataUrl;
        imagePreview.style.display = "block";
      };
      reader.readAsDataURL(file);
    }
  });

  // Save data to storage
  saveButton.addEventListener("click", () => {
    const apiKey = apiKeyInput.value;
    const file = userImageInput.files[0];
    const historyEnabled = historyToggle.checked;

    const dataToSave = {};

    if (apiKey) {
      dataToSave.apiKey = apiKey;
    }

    // Always save history toggle state
    dataToSave.historyEnabled = historyEnabled;

    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        let dataUrl = e.target.result;
        // Fix MIME type if it's image/jpg
        dataUrl = dataUrl.replace('data:image/jpg;', 'data:image/jpeg;');
        dataToSave.userImage = dataUrl;
        saveToStorage(dataToSave);
      };
      reader.readAsDataURL(file);
    } else if (apiKey || dataToSave.historyEnabled !== undefined) {
      // Save if there's API key or history toggle changed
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
      // Reload settings to ensure UI is in sync
      loadSettings();
    });
  }

  // History Tab Functions
  function loadHistory() {
    chrome.storage.local.get(['fittingHistory', 'historyEnabled'], (result) => {
      const history = result.fittingHistory || [];
      const historyEnabled = result.historyEnabled === true;
      
      // Update history info text based on toggle state
      const historyInfoText = document.getElementById('historyInfoText');
      if (!historyEnabled) {
        historyInfoText.innerHTML = '<span style="color: #ff9800;">⚠️ 히스토리 저장이 비활성화되어 있습니다</span>';
      } else {
        historyInfoText.textContent = '최근 20개의 피팅 결과가 저장됩니다';
      }
      
      // Get storage quota info
      chrome.storage.local.getBytesInUse(null, (bytesInUse) => {
        const maxBytes = 10 * 1024 * 1024; // 10MB
        const percentUsed = (bytesInUse / maxBytes) * 100;
        const mbUsed = (bytesInUse / 1024 / 1024).toFixed(2);
        
        // Update or create storage info display
        let storageInfo = document.querySelector('.storage-info');
        if (!storageInfo) {
          storageInfo = document.createElement('div');
          storageInfo.className = 'storage-info';
          storageInfo.style.cssText = 'padding: 10px; background: #f5f5f5; border-radius: 8px; margin-bottom: 16px; font-size: 14px;';
          historyGrid.parentElement.insertBefore(storageInfo, historyGrid);
        }
        
        // Set storage bar color based on usage
        let barColor = '#4CAF50'; // Green
        if (percentUsed > 80) barColor = '#FF5722'; // Red
        else if (percentUsed > 60) barColor = '#FF9800'; // Orange
        
        storageInfo.innerHTML = `
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <span>스토리지 사용량</span>
            <span style="font-weight: 500;">${mbUsed}MB / 10MB (${percentUsed.toFixed(1)}%)</span>
          </div>
          <div style="width: 100%; height: 8px; background: #e0e0e0; border-radius: 4px; overflow: hidden;">
            <div style="width: ${percentUsed}%; height: 100%; background: ${barColor}; transition: width 0.3s;"></div>
          </div>
          ${percentUsed > 80 ? '<div style="color: #FF5722; margin-top: 8px; font-size: 12px;">⚠️ 스토리지 공간이 부족합니다. 오래된 항목을 삭제해주세요.</div>' : ''}
        `;
      });
      
      if (history.length === 0) {
        const emptyMessage = historyEnabled 
          ? `<p>아직 생성된 피팅 이미지가 없습니다</p>
             <p class="empty-hint">웹사이트에서 옷 이미지를 우클릭하고 "AI로 입어보기"를 선택하세요</p>`
          : `<p>히스토리 저장이 비활성화되어 있습니다</p>
             <p class="empty-hint">설정 탭에서 히스토리 저장을 활성화하세요</p>`;
        
        historyGrid.innerHTML = `
          <div class="empty-state">
            ${emptyMessage}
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
    // Use thumbnail for display (backwards compatible)
    img.src = item.resultThumbnail || item.resultImage;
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
    // Use thumbnails for modal display (backwards compatible)
    modalClothImage.src = item.clothThumbnail || item.clothImage || '';
    modalUserImage.src = item.userThumbnail || item.userImage || '';
    // Use compressed result image for modal
    modalResultImage.src = item.resultImage;
    modal.classList.add('show');
  }

  // Clear History
  clearHistoryButton.addEventListener('click', () => {
    if (confirm('모든 히스토리를 삭제하시겠습니까?')) {
      chrome.storage.local.set({ fittingHistory: [] }, () => {
        if (chrome.runtime.lastError) {
          console.error('Failed to clear history:', chrome.runtime.lastError);
          alert('히스토리 삭제 중 오류가 발생했습니다.');
        } else {
          // Show success feedback
          const successMsg = document.createElement('div');
          successMsg.textContent = '히스토리가 삭제되었습니다.';
          successMsg.style.cssText = 'position: fixed; top: 20px; right: 20px; background: #4CAF50; color: white; padding: 12px 20px; border-radius: 4px; z-index: 10000;';
          document.body.appendChild(successMsg);
          setTimeout(() => successMsg.remove(), 2000);
          
          loadHistory();
        }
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
        if (chrome.runtime.lastError) {
          console.error('Failed to get history:', chrome.runtime.lastError);
          alert('히스토리를 불러오는 중 오류가 발생했습니다.');
          return;
        }
        
        let history = result.fittingHistory || [];
        history = history.filter(item => item.id !== currentHistoryItem.id);
        
        chrome.storage.local.set({ fittingHistory: history }, () => {
          if (chrome.runtime.lastError) {
            console.error('Failed to delete item:', chrome.runtime.lastError);
            alert('항목 삭제 중 오류가 발생했습니다.');
          } else {
            modal.classList.remove('show');
            currentHistoryItem = null;
            loadHistory();
            
            // Show success feedback
            const successMsg = document.createElement('div');
            successMsg.textContent = '항목이 삭제되었습니다.';
            successMsg.style.cssText = 'position: fixed; top: 20px; right: 20px; background: #4CAF50; color: white; padding: 12px 20px; border-radius: 4px; z-index: 10000;';
            document.body.appendChild(successMsg);
            setTimeout(() => successMsg.remove(), 2000);
          }
        });
      });
    }
  });

  // Outfit Tab Functions
  async function loadOutfit() {
    const { currentOutfit: outfit } = await chrome.storage.local.get(['currentOutfit']);
    currentOutfit = outfit || { top: null, bottom: null, shoes: null, accessories: [] };
    
    // Update slots
    updateOutfitSlot('top', topSlot, currentOutfit.top);
    updateOutfitSlot('bottom', bottomSlot, currentOutfit.bottom);
    updateOutfitSlot('shoes', shoesSlot, currentOutfit.shoes);
    updateAccessoriesSlot(accessoriesSlot, currentOutfit.accessories);
    
    updateTryOnButton();
  }

  function updateOutfitSlot(category, slotElement, imageUrl) {
    if (imageUrl) {
      slotElement.innerHTML = `
        <img src="${imageUrl}" alt="${category}">
        <button class="remove-btn" data-category="${category}">×</button>
      `;
      slotElement.classList.add('has-item');
      
      const removeBtn = slotElement.querySelector('.remove-btn');
      removeBtn.addEventListener('click', () => removeOutfitItem(category));
    } else {
      slotElement.innerHTML = '<span class="empty-text">비어있음</span>';
      slotElement.classList.remove('has-item');
    }
  }

  function updateAccessoriesSlot(slotElement, accessories) {
    if (accessories && accessories.length > 0) {
      const imagesHtml = accessories.map((url, index) => `
        <img src="${url}" alt="accessory" style="width: ${100/accessories.length}%; max-width: 60px;">
      `).join('');
      
      slotElement.innerHTML = `
        <div style="display: flex; gap: 4px; width: 100%; height: 100%;">
          ${imagesHtml}
        </div>
        <button class="remove-btn" data-category="accessories">×</button>
      `;
      slotElement.classList.add('has-item');
      
      const removeBtn = slotElement.querySelector('.remove-btn');
      removeBtn.addEventListener('click', () => removeOutfitItem('accessories'));
    } else {
      slotElement.innerHTML = '<span class="empty-text">비어있음</span>';
      slotElement.classList.remove('has-item');
    }
  }

  async function removeOutfitItem(category) {
    if (category === 'accessories') {
      currentOutfit.accessories = [];
    } else {
      currentOutfit[category] = null;
    }
    
    await chrome.storage.local.set({ currentOutfit });
    loadOutfit();
  }

  function updateTryOnButton() {
    let itemCount = 0;
    if (currentOutfit.top) itemCount++;
    if (currentOutfit.bottom) itemCount++;
    if (currentOutfit.shoes) itemCount++;
    if (currentOutfit.accessories && currentOutfit.accessories.length > 0) itemCount++;
    
    const itemCountSpan = tryOnOutfitButton.querySelector('.item-count');
    itemCountSpan.textContent = `(${itemCount}/4)`;
    
    tryOnOutfitButton.disabled = itemCount === 0;
  }

  // Clear outfit button
  clearOutfitButton.addEventListener('click', async () => {
    if (confirm('모든 코디 아이템을 초기화하시겠습니까?')) {
      currentOutfit = { top: null, bottom: null, shoes: null, accessories: [] };
      await chrome.storage.local.set({ currentOutfit });
      loadOutfit();
    }
  });

  // Try on outfit button
  tryOnOutfitButton.addEventListener('click', async () => {
    const { userImage } = await chrome.storage.local.get(['userImage']);
    if (!userImage) {
      alert('먼저 설정 탭에서 사용자 사진을 등록해주세요.');
      document.querySelector('[data-tab="settings"]').click();
      return;
    }
    
    // Open preview page in outfit mode
    const previewUrl = chrome.runtime.getURL('fitting-preview.html') + '?mode=outfit';
    chrome.tabs.create({ url: previewUrl });
  });

  // Initial load
  loadSettings();
  if (document.querySelector('.tab-button.active').dataset.tab === 'history') {
    loadHistory();
  }
  loadOutfit();
});
