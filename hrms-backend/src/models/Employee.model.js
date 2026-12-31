const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    employeeCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 40,
    },
    userId: {
      type: String,
      trim: true,
      default: null,
    },
    firstName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    lastName: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    department: {
      type: String,
      trim: true,
      default: '',
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
    },
    designation: {
      type: String,
      trim: true,
      default: '',
    },
    shiftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shift',
      default: null,
    },
    reportingManagerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    joiningDate: {
      type: Date,
      default: Date.now,
    },
    employmentType: {
      type: String,
      enum: ['full_time', 'part_time', 'contract', 'intern'],
      default: 'full_time',
    },
    status: {
      type: String,
      enum: ['active', 'deactivated'],
      default: 'active',
      index: true,
    },
    statusActionDate: {
      type: String,
      trim: true,
      default: '',
    },
    statusChangeReason: {
      type: String,
      trim: true,
      maxlength: 200,
      default: '',
    },
    businessUnit: {
      type: String,
      trim: true,
      default: '',
    },
    officialPhone: {
      type: String,
      trim: true,
      default: '',
    },
    hasOfficialPhone: {
      type: Boolean,
      default: false,
    },
    hasLaptop: {
      type: Boolean,
      default: false,
    },
    isKitEngineer: {
      type: Boolean,
      default: false,
    },
    salaryStructure: {
      basic: { type: Number, default: 0, min: 0 },
      hra: { type: Number, default: 0, min: 0 },
      allowances: { type: Number, default: 0, min: 0 },
      deductions: { type: Number, default: 0, min: 0 },
    },
    salaryTemplateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalaryTemplate',
      default: null,
    },
    attendanceTemplateId: {
      type: String,
      trim: true,
      default: null,
    },
    liveTrackingEnabled: {
      type: Boolean,
      default: false,
    },
    personal: {
      dob: { type: String, trim: true, default: '' },
      gender: { type: String, trim: true, default: '' },
      maritalStatus: { type: String, trim: true, default: '' },
      bloodGroup: { type: String, trim: true, default: '' },
      personalEmail: { type: String, trim: true, lowercase: true, default: '' },
      fatherName: { type: String, trim: true, default: '' },
      motherName: { type: String, trim: true, default: '' },
      spouseName: { type: String, trim: true, default: '' },
      physicallyChallenged: { type: Boolean, default: false },
      currentAddress: { type: String, trim: true, default: '' },
      permanentAddress: { type: String, trim: true, default: '' },
      presentAddress: {
        line1: { type: String, trim: true, default: '' },
        line2: { type: String, trim: true, default: '' },
        city: { type: String, trim: true, default: '' },
        state: { type: String, trim: true, default: '' },
        postalCode: { type: String, trim: true, default: '' },
      },
      permanentAddressDetails: {
        line1: { type: String, trim: true, default: '' },
        line2: { type: String, trim: true, default: '' },
        city: { type: String, trim: true, default: '' },
        state: { type: String, trim: true, default: '' },
        postalCode: { type: String, trim: true, default: '' },
      },
    },
    emergencyContact: {
      name: { type: String, trim: true, default: '' },
      relationship: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
    },
    bankDetails: {
      accountHolderName: { type: String, trim: true, default: '' },
      bankName: { type: String, trim: true, default: '' },
      accountNumber: { type: String, trim: true, default: '' },
      ifscCode: { type: String, trim: true, uppercase: true, default: '' },
      branch: { type: String, trim: true, default: '' },
      vpa: { type: String, trim: true, default: '' },
    },
    statutoryIds: {
      pan: { type: String, trim: true, uppercase: true, default: '' },
      aadhaar: { type: String, trim: true, default: '' },
      aadhaarEnrollmentNumber: { type: String, trim: true, default: '' },
      uan: { type: String, trim: true, default: '' },
      esic: { type: String, trim: true, default: '' },
      pfNumber: { type: String, trim: true, default: '' },
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

employeeSchema.index({ workspaceId: 1, employeeCode: 1 }, { unique: true });
employeeSchema.index(
  { workspaceId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: 'string', $gt: '' } } }
);
employeeSchema.index({ workspaceId: 1, status: 1 });
employeeSchema.index({ workspaceId: 1, department: 1 });

module.exports = mongoose.model('Employee', employeeSchema);
