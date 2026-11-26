/**
 * CampusX Theme Engine
 * Manages Dark / Light theme switching using the strict 4-color palette:
 * #000000 (black), #1F150C (very dark brown), #412D15 (brown), #E1DCC9 (cream)
 */

(function () {
    const STORAGE_KEY = 'campusx_theme';

    const ICONS = {
        sun: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>',
        moon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>'
    };

    function getSystemPreference() {
        if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            return 'dark';
        }
        return 'light';
    }

    function getCurrentTheme() {
        return document.documentElement.getAttribute('data-theme') || 
               localStorage.getItem(STORAGE_KEY) || 
               getSystemPreference();
    }

    function applyTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem(STORAGE_KEY, theme);
        updateToggleButtons(theme);

        // Update Chart.js global defaults if Chart is present
        if (window.Chart && window.Chart.defaults) {
            const isDark = theme === 'dark';
            window.Chart.defaults.color = isDark ? 'rgba(225, 220, 201, 0.75)' : '#412D15';
            window.Chart.defaults.borderColor = isDark ? 'rgba(65, 45, 21, 0.5)' : 'rgba(65, 45, 21, 0.18)';
        }

        // Dispatch a custom event so pages can re-render charts if needed
        window.dispatchEvent(new CustomEvent('campusx-theme-changed', { detail: { theme } }));
    }

    function toggleTheme() {
        const current = getCurrentTheme();
        const target = current === 'dark' ? 'light' : 'dark';
        applyTheme(target);
    }

    function updateToggleButtons(theme) {
        const buttons = document.querySelectorAll('.theme-toggle-btn, [data-action="toggle-theme"]');
        buttons.forEach(btn => {
            const isDark = theme === 'dark';
            // In dark mode, show sun to switch to light; in light mode, show moon to switch to dark
            btn.innerHTML = `${isDark ? ICONS.sun : ICONS.moon} <span class="theme-label">${isDark ? 'Light' : 'Dark'}</span>`;
            btn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
            btn.setAttribute('title', isDark ? 'Switch to light theme' : 'Switch to dark theme');
        });
    }

    // Initialize on DOM load
    document.addEventListener('DOMContentLoaded', () => {
        const theme = getCurrentTheme();
        applyTheme(theme);

        // Bind clicks to any theme toggle buttons on the page
        document.querySelectorAll('.theme-toggle-btn, [data-action="toggle-theme"]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                toggleTheme();
            });
        });
    });

    // Listen for OS system theme changes if user has not set an explicit override
    if (window.matchMedia) {
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
            if (!localStorage.getItem(STORAGE_KEY)) {
                applyTheme(e.matches ? 'dark' : 'light');
            }
        });
    }

    // Expose functions globally
    window.CampusXTheme = {
        getCurrent: getCurrentTheme,
        apply: applyTheme,
        toggle: toggleTheme
    };
})();
