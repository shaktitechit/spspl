const mongoose = require('mongoose');

const employeeAssetSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },
    assetName: { type: String, required: true, trim: true, maxlength: 120 },
    assetCode: { type: String, required: true, uppercase: true, trim: true, maxlength: 40 },
    category: {
      type: String,
      enum: ['laptop', 'mobile', 'access_card', 'vehicle', 'kit', 'other'],
      default: 'laptop',
    },
    serialNumber: { type: String, trim: true, default: '' },
    assignedDate: { type: String, trim: true, default: '' },
    returnDate: { type: String, trim: true, default: '' },
    condition: {
      type: String,
      enum: ['good', 'fair', 'damaged'],
      default: 'good',
    },
    status: {
      type: String,
      enum: ['assigned', 'returned', 'lost'],
      default: 'assigned',
    },
    attachments: [
      {
        fileName: { type: String, trim: true, default: '' },
        fileUrl: { type: String, trim: true, default: '' },
        filePath: { type: String, trim: true, default: '' },
        fileSize: { type: Number, default: 0, min: 0 },
        mimeType: { type: String, trim: true, default: '' },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EmployeeAsset', employeeAssetSchema);
