/**
 * Google Drive Uploader
 * Handles auth, upload, folder management, and metadata retrieval
 */

'use strict';

const { google } = require('googleapis');
const fs = require('fs');
const path = require('path');
const mime = require('mime-types');

class DriveUploader {
  constructor({ clientEmail, privateKey, inputFolderId, processedFolderId }) {
    this.inputFolderId = inputFolderId;
    this.processedFolderId = processedFolderId;

    this.auth = new google.auth.JWT({
      email: clientEmail,
      key: privateKey,
      scopes: ['https://www.googleapis.com/auth/drive'],
    });

    this.drive = google.drive({ version: 'v3', auth: this.auth });
  }

  async validateCredentials() {
    await this.auth.authorize();
    // Verify folder exists
    await this.drive.files.get({
      fileId: this.inputFolderId,
      fields: 'id, name',
    });
  }

  /**
   * Upload a file to Google Drive input folder
   * @returns {Object} { id, name, webViewLink, webContentLink }
   */
  async uploadFile(localPath, driveName) {
    const mimeType = mime.lookup(localPath) || 'image/jpeg';
    const fileSize = fs.statSync(localPath).size;

    const response = await this.drive.files.create({
      requestBody: {
        name: driveName || path.basename(localPath),
        parents: [this.inputFolderId],
        mimeType,
      },
      media: {
        mimeType,
        body: fs.createReadStream(localPath),
      },
      fields: 'id, name, webViewLink, webContentLink, size, createdTime',
    });

    // Make the file publicly viewable (for web dashboard)
    await this.drive.permissions.create({
      fileId: response.data.id,
      requestBody: { role: 'reader', type: 'anyone' },
    });

    return {
      ...response.data,
      localSize: fileSize,
    };
  }

  /**
   * Move a file to the processed folder (after AI processing)
   */
  async moveToProcessed(fileId) {
    // Get current parents
    const file = await this.drive.files.get({
      fileId,
      fields: 'parents',
    });

    await this.drive.files.update({
      fileId,
      addParents: this.processedFolderId,
      removeParents: file.data.parents.join(','),
      fields: 'id, parents',
    });
  }

  /**
   * List recent files in the processed folder (for dashboard)
   */
  async listProcessedFiles(limit = 50) {
    const response = await this.drive.files.list({
      q: `'${this.processedFolderId}' in parents and trashed = false`,
      fields: 'files(id, name, webViewLink, webContentLink, createdTime, size)',
      orderBy: 'createdTime desc',
      pageSize: limit,
    });
    return response.data.files || [];
  }

  /**
   * Create a shareable direct image URL from Drive file ID
   */
  static getDirectUrl(fileId) {
    return `https://drive.google.com/uc?export=view&id=${fileId}`;
  }

  /**
   * Get file metadata
   */
  async getFileMetadata(fileId) {
    const response = await this.drive.files.get({
      fileId,
      fields: 'id, name, webViewLink, webContentLink, createdTime, size, imageMediaMetadata',
    });
    return response.data;
  }
}

module.exports = { DriveUploader };
