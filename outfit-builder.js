// Outfit Builder Panel JavaScript
class OutfitBuilder {
    constructor() {
        this.outfit = {
            top: null,
            bottom: null,
            shoes: null,
            accessories: []
        };
        this.isOpen = false;
        this.initializeElements();
        this.attachEventListeners();
        this.loadOutfitFromStorage();
    }

    initializeElements() {
        this.toggleBtn = document.getElementById('toggleButton');
        this.mainPanel = document.getElementById('mainPanel');
        this.closeBtn = document.getElementById('closePanel');
        this.clearAllBtn = document.getElementById('clearAllBtn');
        this.tryOnBtn = document.getElementById('tryOnBtn');
        this.itemSlots = document.querySelectorAll('.item-slot');
        this.clearBtns = document.querySelectorAll('.clear-btn');
    }

    attachEventListeners() {
        // Toggle panel
        this.toggleBtn.addEventListener('click', () => this.togglePanel());
        this.closeBtn.addEventListener('click', () => this.closePanel());

        // Clear buttons
        this.clearAllBtn.addEventListener('click', () => this.clearAllItems());
        this.clearBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const category = e.target.dataset.category;
                this.clearCategory(category);
            });
        });

        // Try on button
        this.tryOnBtn.addEventListener('click', () => this.tryOnOutfit());

        // Listen for messages from content script
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            if (request.action === 'addToOutfit') {
                this.addItem(request.category, request.imageUrl);
                sendResponse({ success: true });
            }
        });
    }

    togglePanel() {
        this.isOpen = !this.isOpen;
        if (this.isOpen) {
            this.openPanel();
        } else {
            this.closePanel();
        }
    }

    openPanel() {
        this.mainPanel.classList.add('active');
        this.toggleBtn.classList.add('panel-open');
        this.isOpen = true;
    }

    closePanel() {
        this.mainPanel.classList.remove('active');
        this.toggleBtn.classList.remove('panel-open');
        this.isOpen = false;
    }

    addItem(category, imageUrl) {
        if (category === 'accessories') {
            // Handle multiple accessories
            if (this.outfit.accessories.length < 3) {
                this.outfit.accessories.push(imageUrl);
                this.updateAccessoriesDisplay();
            } else {
                this.showNotification('액세서리는 최대 3개까지 추가할 수 있습니다');
            }
        } else {
            // Handle single item categories
            this.outfit[category] = imageUrl;
            this.updateCategoryDisplay(category, imageUrl);
        }
        
        this.saveOutfitToStorage();
        this.updateTryOnButton();
        this.openPanel(); // Open panel when item is added
    }

    updateCategoryDisplay(category, imageUrl) {
        const slot = document.querySelector(`.item-slot[data-category="${category}"]`);
        const section = document.querySelector(`.category-section[data-category="${category}"]`);
        
        if (imageUrl) {
            slot.innerHTML = `<img src="${imageUrl}" alt="${category}" class="item-image">`;
            slot.classList.add('has-item');
            section.classList.add('has-item');
        } else {
            slot.innerHTML = `
                <div class="empty-slot">
                    <span class="empty-text">${this.getEmptyText(category)}</span>
                </div>
            `;
            slot.classList.remove('has-item');
            section.classList.remove('has-item');
        }
    }

    updateAccessoriesDisplay() {
        const slot = document.querySelector('.item-slot[data-category="accessories"]');
        const section = document.querySelector('.category-section[data-category="accessories"]');
        
        if (this.outfit.accessories.length > 0) {
            const accessoriesHtml = this.outfit.accessories.map((url, index) => `
                <div class="accessory-item">
                    <img src="${url}" alt="accessory">
                    <button class="remove-accessory" data-index="${index}">×</button>
                </div>
            `).join('');
            
            slot.innerHTML = `<div class="accessories-container">${accessoriesHtml}</div>`;
            slot.classList.add('has-item');
            section.classList.add('has-item');
            
            // Add remove listeners
            slot.querySelectorAll('.remove-accessory').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const index = parseInt(e.target.dataset.index);
                    this.removeAccessory(index);
                });
            });
        } else {
            slot.innerHTML = `
                <div class="empty-slot">
                    <span class="empty-text">액세서리를 선택하세요</span>
                </div>
            `;
            slot.classList.remove('has-item');
            section.classList.remove('has-item');
        }
    }

    removeAccessory(index) {
        this.outfit.accessories.splice(index, 1);
        this.updateAccessoriesDisplay();
        this.saveOutfitToStorage();
        this.updateTryOnButton();
    }

    clearCategory(category) {
        if (category === 'accessories') {
            this.outfit.accessories = [];
            this.updateAccessoriesDisplay();
        } else {
            this.outfit[category] = null;
            this.updateCategoryDisplay(category, null);
        }
        
        this.saveOutfitToStorage();
        this.updateTryOnButton();
    }

    clearAllItems() {
        this.outfit = {
            top: null,
            bottom: null,
            shoes: null,
            accessories: []
        };
        
        ['top', 'bottom', 'shoes'].forEach(category => {
            this.updateCategoryDisplay(category, null);
        });
        this.updateAccessoriesDisplay();
        
        this.saveOutfitToStorage();
        this.updateTryOnButton();
    }

    updateTryOnButton() {
        const itemCount = this.getItemCount();
        const itemCountSpan = this.tryOnBtn.querySelector('.item-count');
        itemCountSpan.textContent = `(${itemCount}/4)`;
        
        // Enable button if at least one item is selected
        this.tryOnBtn.disabled = itemCount === 0;
    }

    getItemCount() {
        let count = 0;
        if (this.outfit.top) count++;
        if (this.outfit.bottom) count++;
        if (this.outfit.shoes) count++;
        if (this.outfit.accessories.length > 0) count++;
        return count;
    }

    getEmptyText(category) {
        const texts = {
            top: '상의를 선택하세요',
            bottom: '하의를 선택하세요',
            shoes: '신발을 선택하세요',
            accessories: '액세서리를 선택하세요'
        };
        return texts[category] || '아이템을 선택하세요';
    }

    async tryOnOutfit() {
        // Check if user image is set
        const { userImage } = await chrome.storage.local.get(['userImage']);
        if (!userImage) {
            this.showNotification('먼저 확장 프로그램 설정에서 사용자 사진을 등록해주세요');
            chrome.runtime.openOptionsPage();
            return;
        }

        // Save outfit and open preview page
        await this.saveOutfitToStorage();
        
        const previewUrl = chrome.runtime.getURL('fitting-preview.html') + '?mode=outfit';
        chrome.tabs.create({ url: previewUrl });
    }

    async saveOutfitToStorage() {
        await chrome.storage.local.set({ currentOutfit: this.outfit });
    }

    async loadOutfitFromStorage() {
        const { currentOutfit } = await chrome.storage.local.get(['currentOutfit']);
        if (currentOutfit) {
            this.outfit = currentOutfit;
            
            // Update displays
            ['top', 'bottom', 'shoes'].forEach(category => {
                if (this.outfit[category]) {
                    this.updateCategoryDisplay(category, this.outfit[category]);
                }
            });
            
            if (this.outfit.accessories && this.outfit.accessories.length > 0) {
                this.updateAccessoriesDisplay();
            }
            
            this.updateTryOnButton();
        }
    }

    showNotification(message) {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = 'outfit-notification';
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: #1f2937;
            color: white;
            padding: 12px 20px;
            border-radius: 8px;
            font-size: 14px;
            z-index: 1000000;
            animation: slideUp 0.3s ease;
        `;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.style.animation = 'slideDown 0.3s ease';
            setTimeout(() => {
                notification.remove();
            }, 300);
        }, 3000);
    }
}

// Initialize outfit builder when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        new OutfitBuilder();
    });
} else {
    new OutfitBuilder();
}

// Add animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideUp {
        from {
            opacity: 0;
            transform: translate(-50%, 20px);
        }
        to {
            opacity: 1;
            transform: translate(-50%, 0);
        }
    }
    
    @keyframes slideDown {
        from {
            opacity: 1;
            transform: translate(-50%, 0);
        }
        to {
            opacity: 0;
            transform: translate(-50%, 20px);
        }
    }
`;
document.head.appendChild(style);