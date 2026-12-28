import { prepareChart } from './chart.js';

// Parse, triangulate and pack the chart off the animation thread. Transfer
// ownership of the typed arrays so neither side has to copy them.
self.onmessage = ({ data }) => {
    try {
        const chart = prepareChart(data);
        const arrays = [chart.fill, chart.banks, ...chart.rivers].flatMap(Object.values);
        self.postMessage(chart, arrays.map(a => a.buffer));
    } catch (error) {
        self.postMessage({ error: error.message });
    }
};
