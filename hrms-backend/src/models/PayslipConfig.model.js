const mongoose = require('mongoose');

const payslipConfigSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      unique: true,
      index: true,
    },
    templateStyle: {
      type: String,
      enum: ['classic', 'modern', 'compact'],
      default: 'modern',
    },
    accentColor: { type: String, default: '#7c3aed' },
    showCompanyLogo: { type: Boolean, default: true },
    showCompanyAddress: { type: Boolean, default: true },
    showTaxIds: {
      pan: { type: Boolean, default: true },
      tan: { type: Boolean, default: false },
      gstin: { type: Boolean, default: false },
    },
    employeeFields: {
      employeeCode: { type: Boolean, default: true },
      department: { type: Boolean, default: true },
      designation: { type: Boolean, default: true },
      joiningDate: { type: Boolean, default: true },
      bankAccount: { type: Boolean, default: true },
      pan: { type: Boolean, default: true },
      uan: { type: Boolean, default: false },
    },
    showAttendanceSummary: { type: Boolean, default: true },
    showYtdColumns: { type: Boolean, default: false },
    showSignatory: { type: Boolean, default: true },
    footerNote: {
      type: String,
      trim: true,
      default: 'This is a system-generated payslip and does not require a physical signature.',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PayslipConfig', payslipConfigSchema);
