// Work order picture (the whole quotation is inside it): shrink for saving, print as a full A4 page.

export const readPicture = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    resolve(canvas.toDataURL('image/jpeg', 0.8));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This picture could not be read')); };
  img.src = url;
});

// getImage may be async; the window is opened first so the browser does not block it.
// In the print window choose "Save as PDF" to make a PDF.
export const printPicture = async (getImage) => {
  const win = window.open('', '_blank');
  if (!win) return alert('Allow pop-ups to print the picture');
  try {
    const image = await getImage();
    if (!image || !image.startsWith('data:image/')) throw new Error('No picture on this order');
    const size = new Image();
    size.src = image;
    await size.decode();
    const wide = size.width > size.height;
    win.document.write(`<!DOCTYPE html><html><head><title>Work Order</title><style>
@page{size:A4 ${wide ? 'landscape' : 'portrait'};margin:0}
html,body{margin:0;padding:0}
img{display:block;width:100vw;height:100vh;object-fit:contain}
</style></head><body><img src="${image}" onload="setTimeout(function(){window.print()},100)"></body></html>`);
    win.document.close();
  } catch (error) {
    win.close();
    alert(error.message || 'Could not print the picture');
  }
};
