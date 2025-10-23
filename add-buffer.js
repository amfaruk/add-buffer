<script>
// Buffer functionality - Simplified and reliable version
class BufferManager {
    constructor(map) {
        this.map = map;
        this.bufferLayers = [];
        this.intersectionLayers = [];
        this.isSelecting = false;
        this.currentClickListener = null;
        this.selectionLayer = null;
        
        this.initBufferTools();
    }

    initBufferTools() {
        // Initialize buffer controls
        this.setupBufferControls();
    }

    setupBufferControls() {
        // Buffer control event listeners
        document.getElementById('apply-buffer').addEventListener('click', () => {
            this.startSelectionMode();
        });

        document.getElementById('clear-buffers').addEventListener('click', () => {
            this.clearAllBuffers();
        });

        // Buffer control panel toggle
        document.getElementById('buffer-control-button').addEventListener('click', () => {
            const panel = document.getElementById('buffer-control');
            panel.classList.toggle('show');
        });
    }

    startSelectionMode() {
        if (this.isSelecting) {
            this.stopSelectionMode();
            return;
        }

        this.isSelecting = true;
        
        const bufferDistance = parseFloat(document.getElementById('buffer-distance').value);
        const bufferUnit = document.getElementById('buffer-unit').value;
        
        if (isNaN(bufferDistance) || bufferDistance <= 0) {
            this.showMessage('Please enter a valid buffer distance');
            this.isSelecting = false;
            return;
        }

        this.showMessage('🎯 Click on ANY feature (power lines, airports, roads, etc.) to create a buffer');
        this.map.getContainer().style.cursor = 'crosshair';

        // Create a temporary transparent layer that captures all clicks
        this.createSelectionLayer();
        
        // Add click listener to the selection layer
        this.currentClickListener = (e) => {
            this.handleSelectionClick(e, bufferDistance, bufferUnit);
        };
        
        this.selectionLayer.on('click', this.currentClickListener);
    }

    createSelectionLayer() {
        // Create a transparent rectangle that covers the entire map
        this.selectionLayer = L.rectangle(this.map.getBounds(), {
            color: 'transparent',
            weight: 0,
            fillColor: 'transparent',
            fillOpacity: 0,
            className: 'buffer-selection-layer',
            interactive: true
        }).addTo(this.map);
    }

    handleSelectionClick(e, distance, unit) {
        if (!this.isSelecting) return;

        const clickedPoint = e.latlng;
        
        console.log('Selection layer clicked at:', clickedPoint);
        
        // Find the actual feature that was clicked using a different approach
        const clickedFeature = this.findClickedFeature(clickedPoint);
        
        if (clickedFeature) {
            console.log('Found feature for buffering:', clickedFeature);
            this.stopSelectionMode();
            this.createBufferFromFeature(clickedFeature.feature, distance, unit, clickedFeature.layerId);
        } else {
            this.showMessage('❌ No feature found. Click directly on power lines, roads, airports, etc.');
        }
    }

    findClickedFeature(clickedPoint) {
        // Get the current zoom level
        const zoom = this.map.getZoom();
        
        // Try multiple approaches to find the clicked feature
        
        // Approach 1: Check if any feature layer contains the point
        for (const layerId in mapLayers) {
            const layer = mapLayers[layerId];
            const checkbox = document.getElementById(layerId);
            
            if (!layer || !checkbox || !checkbox.checked || !map.hasLayer(layer)) {
                continue;
            }
            
            let foundFeature = null;
            
            layer.eachLayer((featureLayer) => {
                if (foundFeature) return;
                
                // Check if this feature layer was clicked
                if (this.isFeatureClicked(featureLayer, clickedPoint, zoom)) {
                    foundFeature = {
                        feature: featureLayer.feature,
                        layerId: layerId,
                        featureLayer: featureLayer
                    };
                }
            });
            
            if (foundFeature) {
                return foundFeature;
            }
        }
        
        return null;
    }

    isFeatureClicked(featureLayer, clickedPoint, zoom) {
        if (!featureLayer.feature || !featureLayer.feature.geometry) return false;
        
        const geometryType = featureLayer.feature.geometry.type;
        const tolerance = this.getToleranceForZoom(zoom);
        
        switch (geometryType) {
            case 'Point':
                return this.isPointClicked(featureLayer, clickedPoint, tolerance);
            case 'LineString':
            case 'MultiLineString':
                return this.isLineClicked(featureLayer, clickedPoint, tolerance);
            case 'Polygon':
            case 'MultiPolygon':
                return this.isPolygonClicked(featureLayer, clickedPoint);
            default:
                return false;
        }
    }

    isPointClicked(featureLayer, clickedPoint, tolerance) {
        const point = featureLayer.getLatLng ? featureLayer.getLatLng() : null;
        if (!point) return false;
        
        const distance = clickedPoint.distanceTo(point);
        return distance <= tolerance;
    }

    isLineClicked(featureLayer, clickedPoint, tolerance) {
        try {
            const latlngs = featureLayer.getLatLngs ? featureLayer.getLatLngs() : null;
            if (!latlngs) return false;
            
            // Flatten the latlngs array in case it's nested
            const flatLatLngs = this.flattenLatLngs(latlngs);
            
            for (let i = 0; i < flatLatLngs.length - 1; i++) {
                const distance = this.distanceToSegment(clickedPoint, flatLatLngs[i], flatLatLngs[i + 1]);
                if (distance <= tolerance) {
                    return true;
                }
            }
        } catch (error) {
            console.error('Error checking line click:', error);
        }
        return false;
    }

    isPolygonClicked(featureLayer, clickedPoint) {
        try {
            const latlngs = featureLayer.getLatLngs ? featureLayer.getLatLngs() : null;
            if (!latlngs) return false;
            
            // For polygons, check if point is inside
            const polygon = L.polygon(latlngs);
            const bounds = polygon.getBounds();
            return bounds.contains(clickedPoint);
        } catch (error) {
            console.error('Error checking polygon click:', error);
        }
        return false;
    }

    flattenLatLngs(latlngs) {
        const result = [];
        
        const flatten = (arr) => {
            if (Array.isArray(arr) && arr.length > 0 && L.LatLng.prototype.isPrototypeOf(arr[0])) {
                result.push(...arr);
            } else if (Array.isArray(arr)) {
                arr.forEach(item => flatten(item));
            }
        };
        
        flatten(latlngs);
        return result;
    }

    getToleranceForZoom(zoom) {
        // Return tolerance in meters based on zoom level
        const tolerances = {
            6: 5000,   // Very low zoom - large tolerance
            8: 2000,   // Low zoom
            10: 1000,  // Medium zoom
            12: 500,   // Medium-high zoom
            14: 200,   // High zoom
            16: 100,   // Very high zoom
            18: 50     // Maximum zoom
        };
        
        return tolerances[zoom] || 500; // Default tolerance
    }

    async createBufferFromFeature(feature, distance, unit, layerId) {
        const geometryType = feature.geometry.type;
        
        console.log('Creating buffer for:', geometryType, 'from layer:', layerId);
        
        // Show loading message
        this.showMessage('🔄 Creating buffer...');
        
        // Prepare the feature data for the backend
        const featureData = {
            type: 'Feature',
            geometry: feature.geometry,
            properties: feature.properties || {}
        };

        const showIntersections = document.getElementById('show-intersections').checked;
        const layerNames = showIntersections ? this.getIntersectionLayers(layerId) : [];

        try {
            // Call Flask backend to create buffer
            const response = await fetch('/api/buffer/create', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    features: [featureData],
                    distance: distance,
                    unit: unit,
                    layerNames: layerNames
                })
            });

            if (!response.ok) {
                throw new Error(`Server error: ${response.status}`);
            }

            const data = await response.json();
            
            if (data.success) {
                // Display the buffer from backend
                if (data.buffers && data.buffers.length > 0) {
                    data.buffers.forEach(buffer => {
                        this.displayBufferOnMap(buffer, geometryType, layerId, distance, unit);
                    });
                }
                
                // Display intersections if any
                if (data.intersections && data.intersections.length > 0) {
                    this.displayIntersections(data.intersections);
                }
                
                this.showMessage(`✅ ${geometryType} buffer created! Found ${data.intersections.length} intersections.`);
            } else {
                throw new Error(data.error || 'Failed to create buffer');
            }
            
        } catch (error) {
            console.error('Error calling buffer API:', error);
            this.showMessage('⚠️ Using client-side buffer creation');
            this.createClientSideBuffer(feature, distance, unit, geometryType, layerId, showIntersections);
        }
    }

    displayBufferOnMap(bufferData, geometryType, layerId, distance, unit) {
        try {
            // Create Leaflet layer from GeoJSON buffer
            const bufferLayer = L.geoJSON(bufferData, {
                style: {
                    color: this.getBufferColor(geometryType),
                    weight: 3,
                    fillColor: this.getBufferColor(geometryType),
                    fillOpacity: 0.3
                }
            }).addTo(this.map);
            
            // Add popup with buffer info
            bufferLayer.bindPopup(`
                <div class="popup-header">${geometryType} Buffer</div>
                <div class="property-row">
                    <div class="property-name">Source:</div>
                    <div class="property-value">${layerId}</div>
                </div>
                <div class="property-row">
                    <div class="property-name">Distance:</div>
                    <div class="property-value">${distance} ${unit}</div>
                </div>
            `);
            
        
        this.bufferLayers.push(bufferLayer);
        
        // UPDATE THE RESULTS LIST
        this.updateBufferResults();
        
        } catch (error) {
        console.error('Error displaying buffer:', error);
         }

    }

    createClientSideBuffer(feature, distance, unit, geometryType, layerId, showIntersections) {
        const distanceInMeters = this.convertToMeters(distance, unit);
        
        let bufferLayer;
        switch(geometryType) {
            case 'Point':
                bufferLayer = this.createSimplePointBuffer(feature, distanceInMeters);
                break;
            case 'LineString':
            case 'MultiLineString':
                bufferLayer = this.createSimpleLineBuffer(feature, distanceInMeters);
                break;
            case 'Polygon':
            case 'MultiPolygon':
                bufferLayer = this.createSimplePolygonBuffer(feature, distanceInMeters);
                break;
            default:
                this.showMessage('❌ Unsupported geometry type');
                return;
        }
    
    if (bufferLayer) {
        this.bufferLayers.push(bufferLayer);
        // UPDATE THE RESULTS LIST
        this.updateBufferResults();
        this.showMessage(`✅ ${geometryType} buffer created (client-side)!`);
    }

    }

    createSimplePointBuffer(feature, distance) {
        const coords = feature.geometry.coordinates;
        const latlng = L.latLng(coords[1], coords[0]);
        
        return L.circle(latlng, {
            radius: distance,
            color: '#3B82F6',
            weight: 2,
            fillColor: '#3B82F6',
            fillOpacity: 0.2
        }).addTo(this.map);
    }

    createSimpleLineBuffer(feature, distance) {
        try {
            const coords = feature.geometry.type === 'LineString' ? 
                feature.geometry.coordinates : 
                feature.geometry.coordinates[0];
                
            const latlngs = coords.map(coord => L.latLng(coord[1], coord[0]));
            
            // Create buffer circles along the line
            const bufferGroup = L.layerGroup();
            latlngs.forEach(latlng => {
                const circle = L.circle(latlng, {
                    radius: distance,
                    color: '#10B981',
                    weight: 1,
                    fillColor: '#10B981',
                    fillOpacity: 0.15
                });
                bufferGroup.addLayer(circle);
            });
            
            bufferGroup.addTo(this.map);
            return bufferGroup;
            
        } catch (error) {
            console.error('Error creating line buffer:', error);
            return null;
        }
    }

    createSimplePolygonBuffer(feature, distance) {
        try {
            const coords = feature.geometry.type === 'Polygon' ? 
                feature.geometry.coordinates[0] : 
                feature.geometry.coordinates[0][0];
                
            const latlngs = coords.map(coord => L.latLng(coord[1], coord[0]));
            
            // Create buffer circles at polygon vertices
            const bufferGroup = L.layerGroup();
            latlngs.forEach(latlng => {
                const circle = L.circle(latlng, {
                    radius: distance,
                    color: '#EF4444',
                    weight: 1,
                    fillColor: '#EF4444',
                    fillOpacity: 0.15
                });
                bufferGroup.addLayer(circle);
            });
            
            bufferGroup.addTo(this.map);
            return bufferGroup;
            
        } catch (error) {
            console.error('Error creating polygon buffer:', error);
            return null;
        }
    }

    stopSelectionMode() {
        this.isSelecting = false;
        this.map.getContainer().style.cursor = '';
        
        // Remove click listener
        if (this.currentClickListener && this.selectionLayer) {
            this.selectionLayer.off('click', this.currentClickListener);
            this.currentClickListener = null;
        }
        
        // Remove selection layer
        if (this.selectionLayer) {
            this.map.removeLayer(this.selectionLayer);
            this.selectionLayer = null;
        }
    }
    // Add this method to update the buffer results list
updateBufferResults() {
    const resultsContent = document.getElementById('buffer-result-content');
    const resultsPanel = document.getElementById('buffer-results');
    
    console.log('Updating buffer results. Total buffers:', this.bufferLayers.length);
    
    if (this.bufferLayers.length === 0) {
        resultsPanel.style.display = 'none';
        return;
    }
    
    // Show the results panel
    resultsPanel.style.display = 'block';
    resultsContent.innerHTML = '';
    
    // Add each buffer to the results list
    this.bufferLayers.forEach((bufferLayer, index) => {
        const resultItem = document.createElement('div');
        resultItem.className = 'buffer-result-item';
        resultItem.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: start;">
                <div style="flex: 1;">
                    <strong>Buffer ${index + 1}</strong>
                    <div style="font-size: 12px; color: #666; margin-top: 4px;">
                        ${this.getBufferInfo(bufferLayer)}
                    </div>
                </div>
            </div>
            <div class="buffer-actions">
                <button class="buffer-action-btn zoom" onclick="bufferManager.zoomToBuffer(${index})">
                    <i class="fas fa-search"></i> Zoom
                </button>
                <button class="buffer-action-btn remove" onclick="bufferManager.removeBuffer(${index})">
                    <i class="fas fa-times"></i> Remove
                </button>
            </div>
        `;
        
        // Add click event to highlight the buffer
        resultItem.addEventListener('click', (e) => {
            if (!e.target.closest('.buffer-action-btn')) {
                this.highlightBuffer(bufferLayer, index);
            }
        });
        
        resultsContent.appendChild(resultItem);
    });
    
    console.log('Buffer results updated successfully');
}

// Add this method to get buffer information
getBufferInfo(bufferLayer) {
    try {
        // Try to get information from the buffer layer
        if (bufferLayer.feature && bufferLayer.feature.properties) {
            const props = bufferLayer.feature.properties;
            if (props.original_feature_type) {
                return `${props.original_feature_type} Buffer`;
            }
            if (props.buffer_type) {
                return `${props.buffer_type.replace('_', ' ')} Buffer`;
            }
        }
        
        // Check if it's a circle (point buffer)
        if (bufferLayer.getRadius) {
            return `Point Buffer (${Math.round(bufferLayer.getRadius())}m)`;
        }
        
        // Check if it's a layer group (line/polygon buffer)
        if (bufferLayer.eachLayer) {
            let layerCount = 0;
            bufferLayer.eachLayer(() => layerCount++);
            return `Complex Buffer (${layerCount} elements)`;
        }
        
        return 'Custom Buffer';
    } catch (error) {
        return 'Buffer';
    }
}

// Add this method to zoom to a specific buffer
zoomToBuffer(bufferIndex) {
    if (bufferIndex >= 0 && bufferIndex < this.bufferLayers.length) {
        const bufferLayer = this.bufferLayers[bufferIndex];
        
        if (bufferLayer.getBounds) {
            // For layers that have bounds (GeoJSON, Polygon, etc.)
            const bounds = bufferLayer.getBounds();
            this.map.fitBounds(bounds, { padding: [20, 20] });
        } else if (bufferLayer.getLatLng && bufferLayer.getRadius) {
            // For circle buffers (points)
            const center = bufferLayer.getLatLng();
            const radius = bufferLayer.getRadius();
            const bounds = L.latLngBounds(
                [center.lat - radius/111320, center.lng - radius/(111320 * Math.cos(center.lat * Math.PI/180))],
                [center.lat + radius/111320, center.lng + radius/(111320 * Math.cos(center.lat * Math.PI/180))]
            );
            this.map.fitBounds(bounds, { padding: [20, 20] });
        }
        
        this.highlightBuffer(bufferLayer, bufferIndex);
        this.showMessage(`🔍 Zoomed to Buffer ${bufferIndex + 1}`);
    }
}

// Add this method to highlight a buffer
highlightBuffer(bufferLayer, bufferIndex) {
    // Remove previous highlights
    this.removeBufferHighlights();
    
    // Add highlight to the list item
    const resultItems = document.querySelectorAll('.buffer-result-item');
    if (resultItems[bufferIndex]) {
        resultItems[bufferIndex].classList.add('active');
    }
    
    // Add visual highlight to the map
    if (bufferLayer.setStyle) {
        // Store original style
        bufferLayer._originalStyle = {
            weight: bufferLayer.options.weight || 3,
            fillOpacity: bufferLayer.options.fillOpacity || 0.3,
            color: bufferLayer.options.color
        };
        
        // Apply highlight style
        bufferLayer.setStyle({
            weight: 5,
            fillOpacity: 0.5
        });
        
        // Bring to front
        if (bufferLayer.bringToFront) {
            bufferLayer.bringToFront();
        }
    }
    
    // Auto-remove highlight after 3 seconds
    setTimeout(() => {
        this.removeBufferHighlights();
    }, 3000);
}

// Add this method to remove buffer highlights
removeBufferHighlights() {
    // Remove highlights from list items
    document.querySelectorAll('.buffer-result-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Revert buffer styles
    this.bufferLayers.forEach(bufferLayer => {
        if (bufferLayer._originalStyle && bufferLayer.setStyle) {
            bufferLayer.setStyle(bufferLayer._originalStyle);
        }
    });
}

// Add this method to remove a specific buffer
removeBuffer(bufferIndex) {
    if (bufferIndex >= 0 && bufferIndex < this.bufferLayers.length) {
        const bufferLayer = this.bufferLayers[bufferIndex];
        
        // Remove from map
        this.map.removeLayer(bufferLayer);
        
        // Remove from array
        this.bufferLayers.splice(bufferIndex, 1);
        
        // Update the results list
        this.updateBufferResults();
        
        this.showMessage(`🗑️ Buffer ${bufferIndex + 1} removed`);
    }
}

// Add this method to hide the results panel
hideResults() {
    const resultsPanel = document.getElementById('buffer-results');
    resultsPanel.style.display = 'none';
}

    clearAllBuffers() {
        this.stopSelectionMode();
    
    
        // Clear all buffers
        this.bufferLayers.forEach(layer => {
            this.map.removeLayer(layer);
        });
        this.bufferLayers = [];
        this.updateBufferResults();
        // Clear intersections
        this.intersectionLayers.forEach(layer => {
            this.map.removeLayer(layer);
        });
        this.intersectionLayers = [];
        
        this.showMessage('🗑️ All buffers cleared');
    }

    getIntersectionLayers(excludeLayer) {
        return Object.keys(mapLayers).filter(layerId => 
            layerId !== excludeLayer && document.getElementById(layerId)?.checked
        );
    }

    convertToMeters(distance, unit) {
        switch(unit) {
            case 'meters': return distance;
            case 'kilometers': return distance * 1000;
            case 'feet': return distance * 0.3048;
            case 'miles': return distance * 1609.34;
            default: return distance;
        }
    }

    getBufferColor(geometryType) {
        const colors = {
            'Point': '#3B82F6',
            'LineString': '#10B981',
            'MultiLineString': '#10B981',
            'Polygon': '#EF4444',
            'MultiPolygon': '#EF4444'
        };
        return colors[geometryType] || '#6b7280';
    }

    distanceToSegment(point, linePoint1, linePoint2) {
        // Simplified distance calculation
        const dx = linePoint2.lng - linePoint1.lng;
        const dy = linePoint2.lat - linePoint1.lat;
        
        const lengthSquared = dx * dx + dy * dy;
        if (lengthSquared === 0) return point.distanceTo(linePoint1);
        
        const t = Math.max(0, Math.min(1, ((point.lng - linePoint1.lng) * dx + (point.lat - linePoint1.lat) * dy) / lengthSquared));
        
        const projection = {
            lng: linePoint1.lng + t * dx,
            lat: linePoint1.lat + t * dy
        };
        
        return point.distanceTo(projection);
    }

    showMessage(message) {
        const msgBox = document.getElementById('message-box');
        if (msgBox) {
            msgBox.textContent = message;
            msgBox.classList.add('show');
            setTimeout(() => {
                msgBox.classList.remove('show');
            }, 4000);
        }
    }

    displayIntersections(intersections) {
        // Optional: Display intersections if needed
        intersections.forEach(intersection => {
            // Implementation for displaying intersections
        });
    }
}

// Initialize buffer manager
let bufferManager;
map.whenReady(() => {
    bufferManager = new BufferManager(map);
    setTimeout(() => {
        bufferManager.showMessage('🛠️ Buffer tools ready. Click "Create Buffer" then click on features.');
    }, 2000);
});
</script>