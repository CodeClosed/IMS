# Inventory Management System

## Project Overview
This project is a lightweight, client-side Inventory Management System designed to help users track products, stock levels, and total inventory value. It features a responsive UI, real-time data visualization, and persistent local storage.

## Tech Stack
*   **Core:** HTML5, CSS3, Vanilla JavaScript (ES6+)
*   **Libraries:** [Chart.js](https://www.chartjs.org/) (via CDN) for data visualization.
*   **Storage:** Browser `localStorage` for data persistence.
*   **No Build Step:** The project runs directly in the browser without a build process or backend server.

## Project Structure
```text
/
├── inventory.html       # Main application entry point (Inventory View)
├── inventory.js         # Core logic: CRUD operations, event listeners, state management
├── style.css            # Global styles and inventory-specific styling
├── main.css             # Shared/Global styles (if applicable)
├── analysis/            # Folder containing Analysis Dashboard logic
│   ├── analysis.css     # Scoped styles for the analysis dashboard
│   └── analysis.js      # Chart rendering and analytics logic
└── GEMINI.md            # Project documentation context
```

## Key Features

### Inventory Management
*   **CRUD Operations:** Add, update, delete, and list inventory items.
*   **Search & Filter:** Filter products by category and search by name.
*   **Sorting:** Sort inventory by date, name, stock, or price.
*   **Stock Control:** Increment/decrement buttons for quick stock adjustments.
*   **Persistence:** All data is saved to `localStorage` (`inventory_data` key).

### Analysis Dashboard (`/analysis`)
*   **Visual Analytics:** Interactive charts for stock distribution, value per category, and more.
*   **Summary Widgets:** KPIs for low stock, top categories, and capacity usage.
*   **Integration:** Seamlessly reads shared state from `inventory.js` (via global `window.inventory` or local storage).

## Setup & Usage
1.  **Run:** Open `inventory.html` directly in any modern web browser.
2.  **Add Data:** Use the input form to add products.
3.  **View Analysis:** Click the "Analysis" tab in the sidebar to view charts and statistics.

## Development Conventions
*   **JavaScript:** Vanilla JS with no framework dependencies. Global functions are exposed on `window` for HTML event attributes (e.g., `onclick="deleteProduct(id)"`).
*   **CSS:** CSS variables are used for theming (colors, spacing). The analysis module uses a scoped naming convention (`analysis-*`) to prevent style leaks.
*   **Events:** The system uses a custom `inventoryUpdated` event to notify the analysis module when data changes.
