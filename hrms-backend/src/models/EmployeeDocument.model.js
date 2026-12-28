const mongoose = require('mongoose');

const employeeDocumentSchema = new mongoose.Schema(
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
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: {
      type: String,
      enum: ['id_proof', 'offer_letter', 'contract', 'tax', 'education', 'other'],
      default: 'other',
    },
    fileUrl: { type: String, trim: true, default: '' },
    filePath: { type: String, trim: true, default: '' },
    fileName: { type: String, trim: true, default: '' },
    fileSize: { type: Number, default: 0, min: 0 },
    mimeType: { type: String, trim: true, default: '' },
    verified: { type: Boolean, default: false },
    expiryDate: { type: String, trim: true, default: '' },
    uploadedByName: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EmployeeDocument', employeeDocumentSchema);
