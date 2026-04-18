/**
 * Image Processor
 * Handles resizing, optimization, watermarking, and format conversion
 * using Sharp (high-performance libvips-based processing)
 */

'use strict';

const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

class ImageProcessor {
  constructor({ tempDir, autoResize, resizeWidth, resizeHeight, resizeFit,
    jpegQuality, addWatermark, watermarkText }) {
    this.tempDir = tempDir;
    this.autoResize = autoResize;
    this.resizeWidth = resizeWidth;
    this.resizeHeight = resizeHeight;
    this.resizeFit = resizeFit;
    this.jpegQuality = jpegQuality;
    this.addWatermark = addWatermark;
    this.watermarkText = watermarkText;
  }

  /**
   * Process an image: resize, optimize, optionally watermark
   * @param {string} inputPath - Original file path
   * @param {string} outputPath - Where to save processed file
   * @returns {string} outputPath
   */
  async process(inputPath, outputPath) {
    const ext = path.extname(inputPath).toLowerCase();
    const outputExt = path.extname(outputPath).toLowerCase() || ext;

    let pipeline = sharp(inputPath).rotate(); // Auto-rotate based on EXIF

    // Get original metadata
    const metadata = await sharp(inputPath).metadata();

    // Resize if enabled and image is larger than target
    if (this.autoResize) {
      const needsResize =
        metadata.width > this.resizeWidth || metadata.height > this.resizeHeight;
      if (needsResize) {
        pipeline = pipeline.resize(this.resizeWidth, this.resizeHeight, {
          fit: this.resizeFit,
          withoutEnlargement: true,
        });
      }
    }

    // Watermark
    if (this.addWatermark && this.watermarkText) {
      const watermarkSvg = this._createWatermarkSvg(this.watermarkText);
      pipeline = pipeline.composite([{
        input: Buffer.from(watermarkSvg),
        gravity: 'southeast',
      }]);
    }

    // Output format and quality
    if (outputExt === '.jpg' || outputExt === '.jpeg') {
      pipeline = pipeline.jpeg({ quality: this.jpegQuality, progressive: true });
    } else if (outputExt === '.png') {
      pipeline = pipeline.png({ compressionLevel: 8 });
    } else if (outputExt === '.webp') {
      pipeline = pipeline.webp({ quality: this.jpegQuality });
    }

    await pipeline.toFile(outputPath);
    return outputPath;
  }

  /**
   * Generate thumbnail for web dashboard
   */
  async generateThumbnail(inputPath, outputPath, width = 400) {
    await sharp(inputPath)
      .rotate()
      .resize(width, null, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 75, progressive: true })
      .toFile(outputPath);
    return outputPath;
  }

  /**
   * Extract EXIF metadata
   */
  async getMetadata(inputPath) {
    const meta = await sharp(inputPath).metadata();
    return {
      width: meta.width,
      height: meta.height,
      format: meta.format,
      space: meta.space,
      channels: meta.channels,
      hasAlpha: meta.hasAlpha,
      exif: meta.exif ? true : false,
      size: fs.statSync(inputPath).size,
    };
  }

  _createWatermarkSvg(text) {
    const escapedText = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="50">
      <rect width="300" height="50" fill="rgba(0,0,0,0.4)" rx="8"/>
      <text x="150" y="33" font-family="Arial, sans-serif" font-size="20" 
            font-weight="bold" fill="white" text-anchor="middle"
            opacity="0.9">${escapedText}</text>
    </svg>`;
  }
}

module.exports = { ImageProcessor };
