// INFRASENSE | Main Application Script

/**
 * GLOBAL SCOPE FUNCTIONS
 * These are placed on the window object to be accessible from HTML onclick attributes.
 */

window.toggleTheme = function () {
    const isDark = document.documentElement.classList.toggle('dark-theme');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    updateThemeIcon(isDark);
};

window.openAuthModal = function () {
    const modal = document.getElementById('auth-modal');
    if (modal) modal.style.display = 'flex';
};

window.closeAuthModal = function () {
    const modal = document.getElementById('auth-modal');
    if (modal) modal.style.display = 'none';
};

window.signOut = function () {
    if (window.google) {
        google.accounts.id.disableAutoSelect();
    }
    localStorage.removeItem('user');
    location.reload();
};

function updateThemeIcon(isDark) {
    const icon = document.querySelector('#theme-toggle i');
    if (icon) {
        icon.className = isDark ? 'fas fa-sun' : 'fas fa-moon';
    }
}

function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'light';
    if (savedTheme === 'dark') {
        document.documentElement.classList.add('dark-theme');
        updateThemeIcon(true);
    } else {
        document.documentElement.classList.remove('dark-theme');
        updateThemeIcon(false);
    }
}

/**
 * APPLICATION CORE
 */
document.addEventListener('DOMContentLoaded', function () {
    // Basic Setup
    initTheme();
    initLoginState();
    fetchBridges();
    setupEventListeners();
    requestUserLocation();

    function setupEventListeners() {
        // Dashboard Controls
        const refreshBtn = document.getElementById('refresh-btn');
        if (refreshBtn) refreshBtn.addEventListener('click', fetchBridges);

        const simulateBtn = document.getElementById('simulate-btn');
        if (simulateBtn) simulateBtn.addEventListener('click', runSimulation);

        const budgetSlider = document.getElementById('budget-slider');
        if (budgetSlider) budgetSlider.addEventListener('input', updateBudget);

        // Login Form
        const loginForm = document.getElementById('email-login-form');
        if (loginForm) loginForm.addEventListener('submit', handleEmailLogin);

        // Close Modals on outside click
        window.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                e.target.style.display = 'none';
            }
        });
    }

    async function fetchBridges() {
        try {
            const response = await fetch('http://localhost:3000/api/bridges');
            if (!response.ok) throw new Error('API down');
            const bridges = await response.json();
            window.currentBridges = bridges;
            renderAll(bridges);
        } catch (error) {
            console.warn('API Unavailable, using sample data:', error);
            const sampleBridges = getSampleBridges();
            window.currentBridges = sampleBridges;
            renderAll(sampleBridges);
        }
    }

    function renderAll(bridges) {
        updateDashboard(bridges);
        updateAssetList(bridges);
        updateNearbyRiskAreas(window.userLocation, bridges);
        if (typeof initializeMap === 'function') {
            initializeMap(bridges, window.userLocation);
        }
    }

    function updateDashboard(bridges) {
        const highRisk = bridges.filter(b => b.fpi >= 70).length;
        const mediumRisk = bridges.filter(b => b.fpi >= 40 && b.fpi < 70).length;
        const lowRisk = bridges.filter(b => b.fpi < 40).length;
        const totalRisk = bridges.reduce((sum, b) => sum + b.fpi, 0);

        if (document.getElementById('high-risk-count')) document.getElementById('high-risk-count').textContent = highRisk;
        if (document.getElementById('medium-risk-count')) document.getElementById('medium-risk-count').textContent = mediumRisk;
        if (document.getElementById('low-risk-count')) document.getElementById('low-risk-count').textContent = lowRisk;
        if (document.getElementById('total-risk')) document.getElementById('total-risk').textContent = totalRisk;
    }

    function updateAssetList(bridges) {
        const assetList = document.getElementById('asset-list');
        if (!assetList) return;
        assetList.innerHTML = '';

        bridges.forEach(bridge => {
            const riskClass = getRiskClass(bridge.fpi);
            const riskLabel = getRiskLabel(bridge.fpi);

            const assetItem = document.createElement('div');
            assetItem.className = `asset-item ${riskClass}`;
            assetItem.innerHTML = `
                <div class="asset-header">
                    <span class="asset-name">${bridge.name}</span>
                    <span class="risk-badge ${riskClass}">${riskLabel} (${bridge.fpi})</span>
                </div>
                <div class="asset-details">
                    <span><i class="fas fa-map-marker-alt"></i> ${bridge.area}</span>
                    <span><i class="fas fa-calendar"></i> Age: ${bridge.age_years}y</span>
                </div>
            `;

            assetItem.addEventListener('click', () => window.showAssetDetails(bridge));
            assetList.appendChild(assetItem);
        });
    }

    function requestUserLocation() {
        if ("geolocation" in navigator) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const lat = position.coords.latitude;
                    const lng = position.coords.longitude;
                    window.userLocation = { lat, lng };
                    
                    const statusEl = document.getElementById('location-status');
                    if (statusEl) {
                        statusEl.innerHTML = `<i class="fas fa-location-dot text-accent"></i> Current Location: ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
                    }
                    
                    if (window.currentBridges) {
                        renderAll(window.currentBridges);
                    }
                },
                (error) => {
                    console.error("Error getting location:", error);
                    const statusEl = document.getElementById('location-status');
                    if (statusEl) {
                        statusEl.innerHTML = `<i class="fas fa-circle-exclamation text-danger"></i> Location access denied or unavailable.`;
                    }
                }
            );
        }
    }

    function updateNearbyRiskAreas(userCoords, bridges) {
        const listEl = document.getElementById('nearby-risk-list');
        if (!listEl) return;
        
        if (!userCoords) {
            listEl.innerHTML = '<p style="color: var(--text-secondary); font-size: 0.9rem;">Enable location to see nearby risks.</p>';
            return;
        }

        const nearby = bridges
            .map(bridge => {
                const dist = calculateDistance(userCoords.lat, userCoords.lng, bridge.location.lat, bridge.location.lng);
                return { ...bridge, distance: dist };
            })
            .sort((a, b) => a.distance - b.distance)
            .slice(0, 5);

        listEl.innerHTML = '';
        nearby.forEach(bridge => {
            const riskClass = getRiskClass(bridge.fpi);
            const div = document.createElement('div');
            div.className = 'nearby-item';
            div.style.cssText = 'padding: 10px; border-bottom: 1px solid var(--border); cursor: pointer; transition: background 0.2s;';
            div.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: start;">
                    <span style="font-weight: 600; font-size: 0.95rem;">${bridge.name}</span>
                    <span class="risk-badge ${riskClass}" style="font-size: 0.7rem;">${bridge.fpi}</span>
                </div>
                <div style="font-size: 0.8rem; color: var(--text-secondary); margin-top: 4px;">
                    <i class="fas fa-route"></i> ${bridge.distance.toFixed(1)} km away
                </div>
            `;
            div.onclick = () => window.showAssetDetails(bridge);
            div.onmouseover = () => div.style.background = 'var(--bg-offset)';
            div.onmouseout = () => div.style.background = 'transparent';
            listEl.appendChild(div);
        });
    }

    function calculateDistance(lat1, lon1, lat2, lon2) {
        const R = 6371; // Radius of the earth in km
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = 
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    /**
     * AUTHENTICATION
     */
    function initLoginState() {
        const savedUser = localStorage.getItem('user');
        if (savedUser) {
            try {
                const user = JSON.parse(savedUser);
                finalizeLogin(user, true);
            } catch (e) {
                localStorage.removeItem('user');
            }
        }
    }

    function handleEmailLogin(e) {
        e.preventDefault();
        const email = document.getElementById('auth-email').value;
        const name = email.split('@')[0];
        const mockUser = {
            name: name.charAt(0).toUpperCase() + name.slice(1),
            email: email,
            picture: 'https://ui-avatars.com/api/?name=' + name + '&background=2563eb&color=fff'
        };
        finalizeLogin(mockUser);
    }

    function finalizeLogin(user, quiet = false) {
        localStorage.setItem('user', JSON.stringify(user));

        const trigger = document.getElementById('auth-trigger-container');
        if (trigger) trigger.style.display = 'none';

        const profile = document.getElementById('user-profile');
        if (profile) profile.style.display = 'flex';

        const userImg = document.getElementById('user-img');
        if (userImg) userImg.src = user.picture;

        window.closeAuthModal();
        if (!quiet) alert(`Authorized: Welcome, ${user.name}.`);
    }

    window.handleCredentialResponse = function (response) {
        const base64Url = response.credential.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
        finalizeLogin(JSON.parse(jsonPayload));
    };

    /**
     * ASSET DETAILS MODAL
     */
    window.showAssetDetails = function (bridge) {
        const modal = document.getElementById('asset-modal');
        const content = document.getElementById('modal-content');
        if (!modal || !content) return;

        const riskClass = getRiskClass(bridge.fpi);
        const riskLabel = getRiskLabel(bridge.fpi);

        content.innerHTML = `
            <div class="modal-header">
                <h2>${bridge.name}</h2>
                <span class="risk-badge ${riskClass} large">${riskLabel} Risk (FPI: ${bridge.fpi})</span>
            </div>
            <div class="modal-grid" style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 20px;">
                <div class="modal-section">
                    <h3>Metadata</h3>
                    <p>Location: ${bridge.area}</p>
                    <p>Age: ${bridge.age_years} years</p>
                    <p>Last Maint: ${bridge.last_maintenance_date}</p>
                </div>
                <div class="modal-section">
                    <h3>Risk Vectors</h3>
                    <p>Traffic: ${bridge.traffic_load_index}/100</p>
                    <p>Flood: ${bridge.flood_exposure_index}/100</p>
                    <p>Reports: ${bridge.incident_reports_count}</p>
                </div>
            </div>
        `;
        modal.style.display = 'flex';
    };

    window.closeAssetModal = function () {
        const modal = document.getElementById('asset-modal');
        if (modal) modal.style.display = 'none';
    };

    // Helper functions
    function getRiskClass(fpi) { return fpi >= 70 ? 'high' : (fpi >= 40 ? 'medium' : 'low'); }
    function getRiskLabel(fpi) { return fpi >= 70 ? 'High' : (fpi >= 40 ? 'Medium' : 'Low'); }

    function getSampleBridges() {
        return [
            { id: "B-101", name: "Downtown Artery Bridge", area: "Central District", location: { lat: 40.7128, lng: -74.0060 }, age_years: 45, traffic_load_index: 88, flood_exposure_index: 75, incident_reports_count: 17, last_maintenance_date: "2015-03-15", fpi: 88 },
            { id: "B-102", name: "Northside Overpass", area: "Industrial Area", location: { lat: 40.7306, lng: -73.9352 }, age_years: 38, traffic_load_index: 95, flood_exposure_index: 30, incident_reports_count: 23, last_maintenance_date: "2013-08-22", fpi: 92 },
            { id: "B-103", name: "Rivercross Viaduct", area: "Riverside", location: { lat: 40.7484, lng: -73.9857 }, age_years: 28, traffic_load_index: 70, flood_exposure_index: 85, incident_reports_count: 12, last_maintenance_date: "2019-11-10", fpi: 76 },
            { id: "B-104", name: "Westgate Bridge", area: "West Suburbs", location: { lat: 40.6782, lng: -73.9442 }, age_years: 30, traffic_load_index: 65, flood_exposure_index: 20, incident_reports_count: 5, last_maintenance_date: "2020-05-15", fpi: 42 }
        ];
    }

    // Map Resize Helper
    window.addEventListener('resize', () => {
        if (window.map) window.map.invalidateSize();
    });
});