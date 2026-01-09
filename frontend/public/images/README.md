# 📁 Images Folder

This folder contains all images that get compiled into your frontend application.

## 🎯 **How to Use:**

### **Adding New Images:**
1. Place your image files in this folder
2. Reference them in your code as `/images/filename.ext`
3. The images will be automatically compiled and served

### **Current Images:**
- `LogoWhite.png` - White logo for dark mode
- `LogoBlack.png` - Black logo for light mode

### **Logo Usage in Code:**
```tsx
// Dynamic logo based on theme
<img 
  src={darkMode ? "/images/LogoWhite.png" : "/images/LogoBlack.png"}
  alt="Logo" 
  className="w-48 h-48 object-contain"
/>
```

### **Supported Formats:**
- `.svg` - Vector graphics (recommended for logos)
- `.png` - Raster images
- `.jpg` / `.jpeg` - Photographic images
- `.webp` - Modern web-optimized format

### **Best Practices:**
- Use descriptive filenames
- Optimize images for web (compress PNGs, use appropriate SVG sizes)
- Keep file sizes reasonable for fast loading

## 🔄 **Easy Image Exchange:**
Simply replace any image file with the same filename, and it will automatically update in your application!
