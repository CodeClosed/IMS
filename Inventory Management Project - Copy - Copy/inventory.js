/**
 * Inventory Management System Logic
 * Handles CRUD operations, LocalStorage persistence, and UI updates.
 */

// Global State
let inventory = [];
let activityLog = [];
const STORAGE_KEY = 'inventory_data';
const LOG_KEY = 'inventory_logs';

// DOM Elements
const productForm = document.getElementById('productForm');
const productNameInput = document.getElementById('productName');
const productStockInput = document.getElementById('productStock');
const productSourceInput = document.getElementById('productSource');
const productPriceInput = document.getElementById('productPrice');
const productCategoryInput = document.getElementById('productCategory');
const tableBody = document.getElementById('productTable');
const searchInput = document.getElementById('searchInput');
const categoryFilter = document.getElementById('categoryFilter');
const sortOption = document.getElementById('sortOption');

// Status Elements
const totalProductsEl = document.getElementById('totalProducts');
const lowStockProductsEl = document.getElementById('lowStockProducts');
const totalValueEl = document.getElementById('totalValue');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadInventory();
    loadActivityLog();
    renderInventory();
    setupEventListeners();
    setupAutocomplete();

    // If on activity page, render timeline
    if (document.getElementById('activityTimeline')) {
        renderActivityLog();
    }
});

function setupEventListeners() {
    if (productForm) productForm.addEventListener('submit', handleAddProduct);
    if (searchInput) searchInput.addEventListener('input', renderInventory);
    if (categoryFilter) categoryFilter.addEventListener('change', renderInventory);
    if (sortOption) sortOption.addEventListener('change', renderInventory);
}

// --- CRUD Operations ---

function handleAddProduct(e) {
    e.preventDefault();

    const name = productNameInput.value.trim();
    const stock = parseInt(productStockInput.value);
    const source = productSourceInput.value.trim();
    const price = parseFloat(productPriceInput.value);
    let category = productCategoryInput.value.trim();

    if (!name || isNaN(stock) || isNaN(price) || stock < 0 || price < 0 || !category || !source) {
        showToast('Please enter valid product details.', 'error');
        return;
    }

    // Smart Category Handling
    const existingCategory = inventory.find(item => item.category.toLowerCase() === category.toLowerCase());
    if (existingCategory) {
        category = existingCategory.category; // Use existing casing
    } else {
        // New category: Auto-capitalize first letter for consistency
        category = category.charAt(0).toUpperCase() + category.slice(1);
    }

    // Check for duplicate to merge
    const existingIndex = inventory.findIndex(item =>
        item.name.toLowerCase() === name.toLowerCase() &&
        item.category.toLowerCase() === category.toLowerCase() &&
        item.source.toLowerCase() === source.toLowerCase() &&
        Math.abs(item.price - price) < 0.01
    );

    if (existingIndex !== -1) {
        const oldStock = inventory[existingIndex].stock;
        inventory[existingIndex].stock += stock;
        saveInventory();
        logActivity('edit', name, `Added ${stock} more units from ${source} (Merged: ${oldStock} → ${inventory[existingIndex].stock})`);
        showToast('Duplicate found! Stock merged successfully.', 'success');
    } else {
        const newProduct = {
            id: Date.now(),
            name,
            category,
            source,
            stock,
            price
        };
        inventory.push(newProduct);
        saveInventory();
        logActivity('add', newProduct.name, `Added ${stock} units from ${source} in ${category}`);
        showToast('Product added successfully!', 'success');
    }

    renderInventory();
    productForm.reset();
}

function updateProduct(id, field, value) {
    const product = inventory.find(p => p.id === id);
    if (!product) return;

    if (field === 'stock') {
        const oldStock = product.stock;
        product.stock = parseInt(value);
        logActivity('edit', product.name, `Stock updated from ${oldStock} to ${product.stock}`);
    } else if (field === 'price') {
        const oldPrice = product.price;
        product.price = parseFloat(value);
        logActivity('edit', product.name, `Price updated from $${oldPrice} to $${product.price}`);
    }

    saveInventory();
    renderInventory(); // Re-render to update totals and low stock indicators
}

function deleteProduct(id) {
    if (confirm('Are you sure you want to delete this product?')) {
        const product = inventory.find(p => p.id === id);
        inventory = inventory.filter(p => p.id !== id);
        saveInventory();
        if (product) logActivity('delete', product.name, `Deleted product from ${product.category}`);
        renderInventory();
        showToast('Product deleted.', 'info');
    }
}

function clearInventory() {
    if (confirm('Are you sure you want to delete ALL products? This cannot be undone.')) {
        inventory = [];
        saveInventory();
        logActivity('clear', 'System', 'Cleared all inventory data');
        renderInventory();
        showToast('Inventory cleared.', 'info');
    }
}

function adjustStock(id, change) {
    const product = inventory.find(p => p.id === id);
    if (!product) return;

    const newStock = product.stock + change;
    if (newStock < 0) {
        showToast('Stock cannot be negative', 'error');
        return;
    }

    product.stock = newStock;
    saveInventory();
    logActivity('edit', product.name, `Quick stock adjust: ${change > 0 ? '+' : ''}${change} units (New total: ${newStock})`);
    renderInventory();
}

// --- Data Persistence ---

function saveInventory() {
    window.inventory = inventory; // Sync for external modules
    localStorage.setItem(STORAGE_KEY, JSON.stringify(inventory));
    updateStats();
    // Notify analysis module of inventory changes
    window.dispatchEvent(new CustomEvent('inventoryUpdated'));
}

function loadInventory() {
    const data = localStorage.getItem(STORAGE_KEY);
    if (data) {
        inventory = JSON.parse(data);
    }
    window.inventory = inventory; // Sync for external modules
    updateStats();
}

// --- UI Rendering ---

function renderInventory() {
    if (!tableBody) return; // Exit if no table present (e.g. Activity or Profile page)
    tableBody.innerHTML = '';

    // Filter and Sort
    const searchTerm = searchInput.value.toLowerCase();
    let filteredInventory = inventory.filter(item => {
        const matchesSearch = item.name.toLowerCase().includes(searchTerm) ||
            item.category.toLowerCase().includes(searchTerm) ||
            item.source.toLowerCase().includes(searchTerm);
        const matchesCategory = categoryFilter.value === 'All' || item.category === categoryFilter.value;
        return matchesSearch && matchesCategory;
    });

    const sortBy = sortOption.value;
    filteredInventory.sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'stock') return a.stock - b.stock;
        if (sortBy === 'price') return a.price - b.price;
        if (sortBy === 'value') return (b.stock * b.price) - (a.stock * a.price);
        return 0;
    });

    // Render Rows
    if (filteredInventory.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No products found.</td></tr>';
        return;
    }

    filteredInventory.forEach(item => {
        const lowStockClass = item.stock < 5 ? 'low-stock' : '';
        const totalValue = (item.stock * item.price).toFixed(2);

        const stockDisplay = `<input type="number" min="0" value="${item.stock}" 
            onchange="updateProduct(${item.id}, 'stock', this.value)" class="editable-input">`;

        const priceDisplay = `<input type="number" min="0" step="0.01" value="${item.price}" 
            onchange="updateProduct(${item.id}, 'price', this.value)" class="editable-input">`;

        const row = document.createElement('tr');
        row.className = lowStockClass;
        row.innerHTML = `
            <td>${item.name}</td>
            <td><span class="category-badge">${item.category}</span></td>
            <td style="color: #64748b; font-size: 0.9rem;">${item.source}</td>
            <td>
                <div class="qty-control">
                    <button class="qty-btn" onclick="adjustStock(${item.id}, -1)">-</button>
                    ${stockDisplay}
                    <button class="qty-btn" onclick="adjustStock(${item.id}, 1)">+</button>
                </div>
            </td>
            <td>$${priceDisplay}</td>
            <td class="total-value-cell">$${totalValue}</td>
            <td>
                <button class="delete-btn" onclick="deleteProduct(${item.id})">Delete</button>
            </td>
        `;
        tableBody.appendChild(row);
    });

    updateStats();
    updateCategoryDropdowns();
}

function updateCategoryDropdowns() {
    // 1. Get unique categories from inventory
    const categories = new Set(inventory.map(item => item.category));

    // Add default categories
    // 2. Add defaults ONLY if inventory is empty? User said "when there is no data uploaded it should show no catogeries"
    // So we remove defaults entirely.


    const sortedCategories = Array.from(categories).sort();

    // 2. Update Filter Dropdown (keep this for the filter)
    const filterSelect = document.getElementById('categoryFilter');
    if (filterSelect) {
        const currentSelection = filterSelect.value;
        filterSelect.innerHTML = '<option value="All">All Categories</option>';
        sortedCategories.forEach(category => {
            const option = document.createElement('option');
            option.value = category;
            option.textContent = category;
            if (category === currentSelection) option.selected = true;
            filterSelect.appendChild(option);
        });
    }
}

function getUniqueCategories() {
    const categories = new Set(inventory.map(item => item.category));
    return Array.from(categories).sort();
}

function setupAutocomplete() {
    const input = document.getElementById('productCategory');
    const suggestionsList = document.getElementById('categorySuggestions');

    if (!input || !suggestionsList) return;

    input.addEventListener('input', () => {
        showSuggestions(input.value);
    });

    input.addEventListener('focus', () => {
        showSuggestions(input.value);
    });

    // Hide when clicking outside
    document.addEventListener('click', (e) => {
        if (!input.contains(e.target) && !suggestionsList.contains(e.target)) {
            suggestionsList.classList.remove('show');
        }
    });

    function showSuggestions(query) {
        const categories = getUniqueCategories();
        const lowerQuery = query.toLowerCase();

        // Filter categories
        const matches = categories.filter(cat =>
            cat.toLowerCase().includes(lowerQuery)
        );

        if (matches.length === 0) {
            suggestionsList.classList.remove('show');
            return;
        }

        suggestionsList.innerHTML = '';
        matches.forEach(cat => {
            const li = document.createElement('li');
            li.textContent = cat;
            li.onclick = () => {
                input.value = cat;
                suggestionsList.classList.remove('show');
            };
            suggestionsList.appendChild(li);
        });

        suggestionsList.classList.add('show');
    }
}

function updateStats() {
    const totalItems = inventory.length;
    const lowStockCount = inventory.filter(i => i.stock < 5).length;
    const grandTotalValue = inventory.reduce((acc, curr) => acc + (curr.stock * curr.price), 0).toFixed(2);

    if (totalProductsEl) totalProductsEl.innerText = totalItems;
    if (lowStockProductsEl) lowStockProductsEl.innerText = lowStockCount;
    if (totalValueEl) totalValueEl.innerText = `$${grandTotalValue}`;
}

// --- Utilities ---

function showToast(message, type = 'info') {
    // Simple toast implementation
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerText = message;

    // Check if container exists, if not create one
    let container = document.querySelector('.toast-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'toast-container';
        document.body.appendChild(container);
    }

    container.appendChild(toast);

    // Trigger Animation
    setTimeout(() => {
        toast.classList.add('show');
    }, 10);

    // Remove after 3 seconds
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// --- CSV Import/Export ---

function exportCSV() {
    if (inventory.length === 0) {
        showToast('No data to export', 'error');
        return;
    }

    const headers = ['Product Name', 'Category', 'Source', 'Stock', 'Price', 'Total Value'];
    const csvRows = [headers.join(',')];

    inventory.forEach(item => {
        const row = [
            `"${item.name}"`,
            `"${item.category}"`,
            `"${item.source}"`,
            item.stock,
            item.price,
            (item.stock * item.price).toFixed(2)
        ];
        csvRows.push(row.join(','));
    });

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = 'inventory_backup.csv';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    logActivity('export', 'Inventory Export', `Exported ${inventory.length} items to CSV backup`);
    showToast('Inventory exported successfully!', 'success');
}

function importCSV() {
    document.getElementById('csvFileInput').click();
}

function handleCSVImport(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        const text = e.target.result;
        const lines = text.split(/\r?\n/).filter(line => line.trim());

        if (lines.length <= 1) {
            showToast('CSV file is empty or has no data rows', 'error');
            event.target.value = '';
            return;
        }

        let skipped = 0;
        let imported = 0;

        // Skip header row (index 0)
        for (let i = 1; i < lines.length; i++) {
            const row = parseCSVRow(lines[i]);

            if (row.length >= 4) {
                // Support both 4-column (legacy) and 5+ column formats
                const name = row[0] ? row[0].trim() : '';
                const category = row[1] ? row[1].trim() : 'General';
                let source = 'Imported';
                let stockIndex = 2;
                let priceIndex = 3;

                if (row.length >= 5 && isNaN(parseInt(row[2]))) {
                    // Looks like 5-column format: Name, Category, Source, Stock, Price
                    source = row[2] ? row[2].trim() : 'Imported';
                    stockIndex = 3;
                    priceIndex = 4;
                }

                const stock = parseInt(row[stockIndex]);
                const price = parseFloat(row[priceIndex]);

                if (name && !isNaN(stock) && !isNaN(price) && stock >= 0 && price >= 0) {
                    // Merging logic for CSV import
                    const existingIndex = inventory.findIndex(item =>
                        item.name.toLowerCase() === name.toLowerCase() &&
                        item.category.toLowerCase() === category.toLowerCase() &&
                        item.source.toLowerCase() === source.toLowerCase() &&
                        Math.abs(item.price - price) < 0.01
                    );

                    if (existingIndex !== -1) {
                        inventory[existingIndex].stock += stock;
                    } else {
                        inventory.push({
                            id: Date.now() + i,
                            name,
                            category,
                            source,
                            stock,
                            price
                        });
                    }
                    imported++;
                } else {
                    skipped++;
                }
            } else {
                skipped++;
            }
        }

        saveInventory();
        renderInventory();

        if (imported > 0) {
            logActivity('import', 'CSV Import', `Imported ${imported} items successfully.${skipped > 0 ? ` Skipped ${skipped} lines.` : ''}`);
            showToast(`Imported ${imported} items${skipped > 0 ? `. Skipped ${skipped} malformed rows.` : '.'}`, 'success');
        } else {
            showToast(`No valid items found. Skipped ${skipped} malformed rows.`, 'error');
        }

        event.target.value = ''; // Reset file input for future imports
    };

    reader.onerror = function () {
        showToast('Error reading file', 'error');
        event.target.value = '';
    };

    reader.readAsText(file);
}

// Parse CSV row handling quoted fields
function parseCSVRow(row) {
    const result = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < row.length; i++) {
        const char = row[i];

        if (inQuotes) {
            if (char === '"') {
                if (row[i + 1] === '"') {
                    current += '"';
                    i++; // Skip escaped quote
                } else {
                    inQuotes = false;
                }
            } else {
                current += char;
            }
        } else {
            if (char === '"') {
                inQuotes = true;
            } else if (char === ',') {
                result.push(current);
                current = '';
            } else {
                current += char;
            }
        }
    }

    result.push(current); // Add last field
    return result;
}

// --- Activity Log Logic ---

function loadActivityLog() {
    const data = localStorage.getItem(LOG_KEY);
    if (data) {
        activityLog = JSON.parse(data);
    }
}

function logActivity(action, itemName, details) {
    const log = {
        id: Date.now(),
        timestamp: new Date().toISOString(),
        action,
        itemName,
        details
    };

    activityLog.unshift(log); // Add to top
    if (activityLog.length > 100) activityLog.pop(); // Keep last 100

    localStorage.setItem(LOG_KEY, JSON.stringify(activityLog));

    // Only fetch element here to avoid null error on other pages, 
    // but better to just try rendering safely
    renderActivityLog();
}

function renderActivityLog() {
    const timeline = document.getElementById('activityTimeline');
    if (!timeline) return;

    timeline.innerHTML = '';

    if (activityLog.length === 0) {
        timeline.innerHTML = '<div style="text-align:center;color:#64748b;padding:20px;">No activity recorded yet.</div>';
        return;
    }

    activityLog.forEach(log => {
        const date = new Date(log.timestamp);
        const timeStr = date.toLocaleString();

        let icon = '📝';
        let iconClass = 'icon-edit';

        if (log.action === 'add') { icon = '➕'; iconClass = 'icon-add'; }
        else if (log.action === 'delete') { icon = '🗑️'; iconClass = 'icon-delete'; }
        else if (log.action === 'clear') { icon = '🧹'; iconClass = 'icon-clear'; }
        else if (log.action === 'import') { icon = '📥'; iconClass = 'icon-import'; }

        const item = document.createElement('div');
        item.className = 'activity-item';
        item.innerHTML = `
            <div class="activity-icon ${iconClass}">
                ${icon}
            </div>
            <div class="activity-content">
                <div class="activity-header">
                    <span class="activity-title">${log.itemName}</span>
                    <span class="activity-time">${timeStr}</span>
                </div>
                <div class="activity-details">${log.details}</div>
            </div>
        `;
        timeline.appendChild(item);
    });
}

function clearActivityLog() {
    if (confirm('Clear all activity history?')) {
        activityLog = [];
        localStorage.setItem(LOG_KEY, JSON.stringify(activityLog));
        renderActivityLog();
        showToast('Activity log cleared', 'info');
    }
}

window.clearActivityLog = clearActivityLog;

// Expose functions globally for HTML onclick attributes
window.addProduct = handleAddProduct; // Though we use addEventListener now, keeping for safety if button has onclick
window.updateProduct = updateProduct;
window.deleteProduct = deleteProduct;
window.clearInventory = clearInventory;
window.adjustStock = adjustStock;
window.exportCSV = exportCSV;
window.importCSV = importCSV;
window.handleCSVImport = handleCSVImport;
