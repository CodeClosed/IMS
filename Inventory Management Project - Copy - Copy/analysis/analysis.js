/**
 * Analysis Dashboard JavaScript
 * Handles chart rendering, tab switching, and data computations.
 * Uses global 'inventory' array from inventory.js - no data duplication.
 */

// Chart instances storage for cleanup
const analysisCharts = {};

// Color palette for charts - Matching main.css and Profile page
const CHART_COLORS = {
    primary: '#4f46e5',      // Indigo 600
    primaryLight: '#818cf8', // Indigo 400
    success: '#10b981',      // Emerald 500
    successLight: '#34d399', // Emerald 400
    warning: '#f59e0b',      // Amber 500
    warningLight: '#fbbf24', // Amber 400
    danger: '#ef4444',       // Red 500
    dangerLight: '#f87171',  // Red 400
    info: '#0ea5e9',         // Sky 500
    infoLight: '#38bdf8',    // Sky 400
    slate: '#475569',        // Slate 600
    textMain: '#1e293b'      // Slate 800
};

const CATEGORY_COLORS = {
    'General': '#4f46e5',     // Indigo
    'Electronics': '#0ea5e9', // Sky
    'Stationery': '#f59e0b',  // Amber
    'Food': '#ef4444',        // Red
    'Clothing': '#10b981',    // Emerald
    'Others': '#8b5cf6'       // Violet
};

const LOW_STOCK_THRESHOLD = 5;
const DEFAULT_CAPACITY = 1000;

// Set Chart.js Defaults for a premium look
if (window.Chart) {
    Chart.defaults.font.family = "'Inter', system-ui, -apple-system, sans-serif";
    Chart.defaults.color = '#64748b'; // text-muted
    Chart.defaults.plugins.tooltip.backgroundColor = '#1e293b'; // text-main (dark)
    Chart.defaults.plugins.tooltip.padding = 12;
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
    Chart.defaults.plugins.tooltip.titleFont = { size: 13, weight: '600' };
}

// Helper: Create Gradient
function getGradient(ctx, colorStart, colorEnd) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, colorStart);
    gradient.addColorStop(1, colorEnd || colorStart + '33'); // Default to fade to transparent
    return gradient;
}

document.addEventListener('DOMContentLoaded', () => {
    setupAnalysisTabSwitching();
    // Listen for inventory updates
    window.addEventListener('inventoryUpdated', () => {
        if (isAnalysisTabActive()) {
            renderAllCharts();
            updateWidgets();
        }
    });

    // Handle Window Resize for Charts
    let resizeTimer;
    window.addEventListener('resize', () => {
        if (isAnalysisTabActive()) {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                renderAllCharts();
            }, 250); // Debounce resize
        }
    });
});

/**
 * Setup tab switching between Inventory and Analysis
 */
function setupAnalysisTabSwitching() {
    const analysisTabLink = document.getElementById('analysisTabLink');
    const inventoryTabLink = document.getElementById('inventoryTabLink');
    const inventoryMain = document.querySelector('.inventory-main');
    const analysisSection = document.getElementById('analysisSection');
    const statsSection = document.querySelector('.stats');

    if (!analysisTabLink || !analysisSection) return;

    function showAnalysis() {
        // Hide inventory content
        if (inventoryMain) inventoryMain.style.display = 'none';
        if (statsSection) statsSection.style.display = 'none';

        // Show analysis
        analysisSection.style.display = 'block';

        // Update active states
        if (inventoryTabLink) inventoryTabLink.classList.remove('active');
        analysisTabLink.classList.add('active');

        // Render charts
        renderAllCharts();
        updateWidgets();
    }

    function showInventory() {
        // Show inventory content
        if (inventoryMain) inventoryMain.style.display = 'flex';
        if (statsSection) statsSection.style.display = 'grid';

        // Hide analysis
        analysisSection.style.display = 'none';

        // Update active states
        if (inventoryTabLink) inventoryTabLink.classList.add('active');
        analysisTabLink.classList.remove('active');

        // Destroy charts to free memory
        destroyAllCharts();
    }

    analysisTabLink.addEventListener('click', (e) => {
        e.preventDefault();
        showAnalysis();
    });

    if (inventoryTabLink) {
        inventoryTabLink.addEventListener('click', (e) => {
            e.preventDefault();
            showInventory();
        });
    }

    // Check URL hash for direct navigation
    if (window.location.hash === '#analysis') {
        showAnalysis();
    }
}

function isAnalysisTabActive() {
    const analysisSection = document.getElementById('analysisSection');
    return analysisSection && analysisSection.style.display !== 'none';
}

/**
 * Update summary widgets (Simplified)
 */
function updateWidgets() {
    const data = getInventoryData();

    // 1. Low Stock Widget
    const lowStockPercent = data.totalProducts > 0
        ? ((data.lowStockCount / data.totalProducts) * 100).toFixed(0)
        : 0;

    setText('widgetLowStock', `${lowStockPercent}%`);

    // 2. Top Category Widget
    setText('widgetTopCategory', `$${formatNumber(data.topCategoryValue)}`);
    setText('widgetTopCategoryName', data.topCategoryName || 'N/A');

    // Refresh icons just in case
    if (window.lucide) window.lucide.createIcons();
}

// Helper to safely set text
function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
}

function formatNumber(num) {
    return num >= 1000 ? (num / 1000).toFixed(1) + 'k' : num;
}

/**
 * Get computed inventory data for charts
 */
function getInventoryData() {
    // Access global inventory from inventory.js
    const inv = window.inventory || [];

    const categoryQuantities = {};
    const categoryValues = {};
    const productQuantities = {};
    const productValues = {};
    const lowStockProducts = [];
    const priceQuantityData = [];

    let totalValue = 0;
    let totalStock = 0;
    let lowStockCount = 0;

    inv.forEach(item => {
        const itemValue = item.stock * item.price;
        totalValue += itemValue;
        totalStock += item.stock;

        // Category aggregations
        if (!categoryQuantities[item.category]) {
            categoryQuantities[item.category] = 0;
            categoryValues[item.category] = 0;
        }
        categoryQuantities[item.category] += item.stock;
        categoryValues[item.category] += itemValue;

        // Product data
        productQuantities[item.name] = item.stock;
        productValues[item.name] = itemValue;

        // Low stock
        if (item.stock < LOW_STOCK_THRESHOLD) {
            lowStockCount++;
            lowStockProducts.push({ name: item.name, stock: item.stock });
        }

        // Scatter data
        priceQuantityData.push({ x: item.price, y: item.stock, name: item.name });
    });

    // Top category by value
    let topCategoryName = '';
    let topCategoryValue = 0;
    Object.entries(categoryValues).forEach(([cat, val]) => {
        if (val > topCategoryValue) {
            topCategoryValue = val;
            topCategoryName = cat;
        }
    });

    // Average price by category
    const categoryPrices = {};
    const categoryCounts = {};
    inv.forEach(item => {
        if (!categoryPrices[item.category]) {
            categoryPrices[item.category] = 0;
            categoryCounts[item.category] = 0;
        }
        categoryPrices[item.category] += item.price;
        categoryCounts[item.category]++;
    });
    const avgPriceByCategory = {};
    Object.keys(categoryPrices).forEach(cat => {
        avgPriceByCategory[cat] = categoryPrices[cat] / categoryCounts[cat];
    });

    // Top 5 products by value
    const topProducts = Object.entries(productValues)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

    return {
        totalProducts: inv.length,
        totalValue,
        totalStock,
        lowStockCount,
        topCategoryName,
        topCategoryValue,
        categoryQuantities,
        categoryValues,
        productQuantities,
        productValues,
        lowStockProducts,
        priceQuantityData,
        avgPriceByCategory,
        topProducts
    };
}

/**
 * Destroy all chart instances
 */
function destroyAllCharts() {
    Object.values(analysisCharts).forEach(chart => {
        if (chart) chart.destroy();
    });
    Object.keys(analysisCharts).forEach(key => delete analysisCharts[key]);
}

/**
 * Render all charts
 */
function renderAllCharts() {
    destroyAllCharts();

    const data = getInventoryData();

    // Initialize Icons
    if (window.lucide) {
        window.lucide.createIcons();
    }

    if (data.totalProducts === 0) {
        showEmptyState();
        return;
    }

    hideEmptyState();

    // Core Charts
    renderCategoryQuantityChart(data);
    renderStockPerProductChart(data);
    renderValuePerProductChart(data);
    renderCategoryValueChart(data);
    renderLowStockChart(data);

    // Advanced Charts (now mandatory)
    renderPriceVsQuantityChart(data);
    renderAvgPriceByCategoryChart(data);
    renderTopProductsChart(data);
}

function showEmptyState() {
    const emptyEl = document.getElementById('analysisEmpty');
    const gridEl = document.querySelector('.analysis-grid');
    if (emptyEl) emptyEl.style.display = 'block';
    if (gridEl) gridEl.style.display = 'none';
}

function hideEmptyState() {
    const emptyEl = document.getElementById('analysisEmpty');
    const gridEl = document.querySelector('.analysis-grid');
    if (emptyEl) emptyEl.style.display = 'none';
    if (gridEl) gridEl.style.display = 'grid';
}

/**
 * Chart 1: Inventory by Category (Doughnut - Modern)
 */
function renderCategoryQuantityChart(data) {
    const ctx = document.getElementById('chartCategoryQty');
    if (!ctx) return;

    const labels = Object.keys(data.categoryQuantities);
    const values = Object.values(data.categoryQuantities);
    const colors = [CHART_COLORS.primary, CHART_COLORS.success, CHART_COLORS.warning, CHART_COLORS.danger, CHART_COLORS.info];

    analysisCharts.categoryQty = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: colors,
                borderWidth: 0,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '75%', // Thinner donut
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { padding: 20, usePointStyle: true, boxWidth: 8 }
                }
            }
        }
    });
}

/**
 * Chart 2: Stock per Product (Bar - Rounded)
 */
function renderStockPerProductChart(data) {
    const canvas = document.getElementById('chartStockPerProduct');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const labels = Object.keys(data.productQuantities);
    const values = Object.values(data.productQuantities);

    // Create gradients for each bar
    const backgroundColors = values.map(v => {
        if (v < LOW_STOCK_THRESHOLD) {
            return getGradient(ctx, CHART_COLORS.danger, CHART_COLORS.danger + '33');
        }
        return getGradient(ctx, CHART_COLORS.primary, CHART_COLORS.primary + '33');
    });

    analysisCharts.stockPerProduct = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Stock',
                data: values,
                backgroundColor: backgroundColors,
                borderColor: values.map(v => v < LOW_STOCK_THRESHOLD ? CHART_COLORS.danger : CHART_COLORS.primary),
                borderWidth: 1,
                borderRadius: 6,
                barPercentage: 0.5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, grid: { color: '#f1f5f9' }, border: { display: false } },
                x: { grid: { display: false }, border: { display: false } }
            }
        }
    });
}

/**
 * Chart 3: Inventory Value per Product (Horizontal Bar - Rounded)
 */
function renderValuePerProductChart(data) {
    const canvas = document.getElementById('chartValuePerProduct');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const sorted = Object.entries(data.productValues).sort((a, b) => b[1] - a[1]);
    const labels = sorted.map(e => e[0]);
    const values = sorted.map(e => e[1]);

    analysisCharts.valuePerProduct = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Value ($)',
                data: values,
                backgroundColor: getGradient(ctx, CHART_COLORS.success, CHART_COLORS.success + '33'),
                borderColor: CHART_COLORS.success,
                borderWidth: 1,
                borderRadius: 4,
                barPercentage: 0.6
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { beginAtZero: true, grid: { color: '#f1f5f9' }, border: { display: false } },
                y: { grid: { display: false }, border: { display: false } }
            }
        }
    });
}

/**
 * Chart 4: Inventory Value by Category (Doughnut - Modern)
 */
function renderCategoryValueChart(data) {
    const ctx = document.getElementById('chartCategoryValue');
    if (!ctx) return;

    const labels = Object.keys(data.categoryValues);
    const values = Object.values(data.categoryValues);
    const colors = [CHART_COLORS.info, CHART_COLORS.purple, CHART_COLORS.success, CHART_COLORS.warning, CHART_COLORS.danger];

    analysisCharts.categoryValue = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: colors,
                borderWidth: 0,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '75%',
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { padding: 20, usePointStyle: true, boxWidth: 8 }
                },
                tooltip: {
                    callbacks: { label: (c) => ` $${c.parsed.toFixed(2)}` }
                }
            }
        }
    });
}

/**
 * Chart 5: Low Stock Items (Bar - Rounded)
 */
function renderLowStockChart(data) {
    const canvas = document.getElementById('chartLowStock');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const lowItems = data.lowStockProducts.sort((a, b) => a.stock - b.stock);
    const labels = lowItems.map(i => i.name);
    const values = lowItems.map(i => i.stock);

    if (labels.length === 0) {
        canvas.parentElement.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#94a3b8;flex-direction:column;gap:10px;"><p style="font-size:2rem;">🎉</p><p>No low stock items</p></div>';
        return;
    }

    analysisCharts.lowStock = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Stock',
                data: values,
                backgroundColor: getGradient(ctx, CHART_COLORS.danger, CHART_COLORS.danger + '33'),
                borderColor: CHART_COLORS.danger,
                borderWidth: 1,
                borderRadius: 4,
                barPercentage: 0.5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: {
                    beginAtZero: true,
                    max: LOW_STOCK_THRESHOLD,
                    grid: { color: '#f1f5f9' },
                    border: { display: false }
                },
                x: { grid: { display: false }, border: { display: false } }
            }
        }
    });
}

/**
 * Chart 6: Price vs Quantity (Scatter)
 */
function renderPriceVsQuantityChart(data) {
    const canvas = document.getElementById('chartPriceVsQty');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    analysisCharts.priceVsQty = new Chart(ctx, {
        type: 'scatter',
        data: {
            datasets: [{
                label: 'Product',
                data: data.priceQuantityData,
                backgroundColor: CHART_COLORS.primary,
                borderColor: CHART_COLORS.primaryLight,
                borderWidth: 1,
                pointRadius: 6,
                pointHoverRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: {
                    title: { display: true, text: 'Price ($)', color: '#94a3b8' },
                    beginAtZero: true,
                    grid: { color: '#f1f5f9' },
                    border: { display: false }
                },
                y: {
                    title: { display: true, text: 'Qty', color: '#94a3b8' },
                    beginAtZero: true,
                    grid: { color: '#f1f5f9' },
                    border: { display: false }
                }
            }
        }
    });
}

/**
 * Chart 7: Average Price by Category (Bar)
 */
function renderAvgPriceByCategoryChart(data) {
    const canvas = document.getElementById('chartAvgPrice');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const labels = Object.keys(data.avgPriceByCategory);
    const values = Object.values(data.avgPriceByCategory);

    analysisCharts.avgPrice = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Avg Price ($)',
                data: values,
                backgroundColor: getGradient(ctx, CHART_COLORS.info, CHART_COLORS.info + '33'),
                borderColor: CHART_COLORS.info,
                borderWidth: 1,
                borderRadius: 4,
                barPercentage: 0.6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, grid: { color: '#f1f5f9' }, border: { display: false } },
                x: { grid: { display: false }, border: { display: false } }
            }
        }
    });
}

/**
 * Chart 8: Top 5 Products by Value (Horizontal Bar)
 */
function renderTopProductsChart(data) {
    const canvas = document.getElementById('chartTopProducts');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const labels = data.topProducts.map(p => p[0]);
    const values = data.topProducts.map(p => p[1]);

    const colors = values.map((v, i) => {
        const opacities = [1, 0.8, 0.6, 0.4, 0.2];
        return getGradient(ctx, CHART_COLORS.primary, CHART_COLORS.primary + (Math.round(opacities[i] * 255)).toString(16).padStart(2, '0'));
    });

    analysisCharts.topProducts = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Total Value ($)',
                data: values,
                backgroundColor: colors,
                borderColor: CHART_COLORS.primary,
                borderWidth: 1,
                borderRadius: 4,
                barPercentage: 0.6
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { beginAtZero: true, grid: { color: '#f1f5f9' }, border: { display: false } },
                y: { grid: { display: false }, border: { display: false } }
            }
        }
    });
}

// Expose for potential external use
window.renderAllCharts = renderAllCharts;
window.updateWidgets = updateWidgets;
