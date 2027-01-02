// Decodes a relief sheet away from the page and keeps one channel, top row first, so that the page only
// copies a quarter of the bytes to the GPU.
self.onmessage = async ({ data: { id, bytes } }) => {
    try {
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        const { width, height } = bitmap, canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        const rgba = context.getImageData(0, 0, width, height).data, gray = new Uint8Array(width * height);
        for (let i = 0, j = 0; i < gray.length; i++, j += 4) gray[i] = rgba[j];
        self.postMessage({ id, width, height, gray }, [gray.buffer]);
    } catch (error) {
        self.postMessage({ id, error: String(error) });
    }
};
