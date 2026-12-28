"use client";

import { useEffect, useState } from "react";
import { ArrowRightLeft, Building, CreditCard, Phone, Save, ShieldCheck, User } from "lucide-react";
import { toast } from "sonner";
import { useUpdateEmployeeMutation } from "@/store/api/employeeApiSlice";
import { useGetAttendanceSettingsQuery } from "@/store/api/attendanceApiSlice";
import { ShiftAttendanceTemplateModal } from "@/components/hrms/ShiftAttendanceTemplateModal";
import type { Employee } from "@/types/hrms";

export function EmployeeProfileTab({
  workspaceId,
  employee,
}: {
  workspaceId: string;
  employee: Employee;
}) {
  const [updateEmployee, { isLoading: saving }] = useUpdateEmployeeMutation();
  const { data: settingsRes } = useGetAttendanceSettingsQuery(workspaceId);
  const templates = settingsRes?.data.settings.attendanceTemplates ?? [];
  const [showShiftTemplateModal, setShowShiftTemplateModal] = useState(false);
  const assignedTemplate = employee.attendanceTemplateId
    ? templates.find((t) => t._id === employee.attendanceTemplateId) || null
    : null;

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    department: "",
    designation: "",
    employmentType: "full_time" as Employee["employmentType"],
    status: "active" as Employee["status"],
    attendanceTemplateId: "" as string,
    personal: {
      dob: "",
      gender: "",
      maritalStatus: "",
      bloodGroup: "",
      personalEmail: "",
      currentAddress: "",
      permanentAddress: "",
    },
    emergencyContact: { name: "", relationship: "", phone: "" },
    bankDetails: {
      accountHolderName: "",
      bankName: "",
      accountNumber: "",
      ifscCode: "",
      branch: "",
    },
    statutoryIds: { pan: "", aadhaar: "", uan: "", esic: "" },
  });

  useEffect(() => {
    setForm({
      firstName: employee.firstName || "",
      lastName: employee.lastName || "",
      email: employee.email || "",
      phone: employee.phone || "",
      department: employee.department || "",
      designation: employee.designation || "",
      employmentType: employee.employmentType || "full_time",
      status: employee.status || "active",
      attendanceTemplateId: employee.attendanceTemplateId || "",
      personal: {
        dob: employee.personal?.dob || "",
        gender: employee.personal?.gender || "",
        maritalStatus: employee.personal?.maritalStatus || "",
        bloodGroup: employee.personal?.bloodGroup || "",
        personalEmail: employee.personal?.personalEmail || "",
        currentAddress: employee.personal?.currentAddress || "",
        permanentAddress: employee.personal?.permanentAddress || "",
      },
      emergencyContact: {
        name: employee.emergencyContact?.name || "",
        relationship: employee.emergencyContact?.relationship || "",
        phone: employee.emergencyContact?.phone || "",
      },
      bankDetails: {
        accountHolderName: employee.bankDetails?.accountHolderName || "",
        bankName: employee.bankDetails?.bankName || "",
        accountNumber: employee.bankDetails?.accountNumber || "",
        ifscCode: employee.bankDetails?.ifscCode || "",
        branch: employee.bankDetails?.branch || "",
      },
      statutoryIds: {
        pan: employee.statutoryIds?.pan || "",
        aadhaar: employee.statutoryIds?.aadhaar || "",
        uan: employee.statutoryIds?.uan || "",
        esic: employee.statutoryIds?.esic || "",
      },
    });
  }, [employee]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateEmployee({ workspaceId, employeeId: employee._id, body: form }).unwrap();
      toast.success("Employee profile updated");
    } catch {
      toast.error("Failed to update profile");
    }
  };

  return (
    <>
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{saving ? "Saving..." : "Save Profile"}</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Work Information */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Building className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Work Information</h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold mb-1">First Name</label>
              <input
                type="text"
                required
                value={form.firstName}
                onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Last Name</label>
              <input
                type="text"
                value={form.lastName}
                onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Work Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Department</label>
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Designation</label>
              <input
                type="text"
                value={form.designation}
                onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Employment Type</label>
              <select
                value={form.employmentType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    employmentType: e.target.value as Employee["employmentType"],
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              >
                <option value="full_time">Full Time</option>
                <option value="part_time">Part Time</option>
                <option value="contract">Contract</option>
                <option value="intern">Intern</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as Employee["status"] }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              >
                <option value="active">Active</option>
                <option value="on_leave">On Leave</option>
                <option value="resigned">Resigned</option>
                <option value="terminated">Terminated</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Attendance Template</label>
              {assignedTemplate ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted/40 px-3 py-2 text-xs">
                  <span className="font-semibold text-foreground">
                    {assignedTemplate.name} ({assignedTemplate.code})
                  </span>
                  {templates.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setShowShiftTemplateModal(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition cursor-pointer"
                    >
                      <ArrowRightLeft className="h-3 w-3" />
                      <span>Shift Template</span>
                    </button>
                  )}
                </div>
              ) : (
                <select
                  value={form.attendanceTemplateId}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, attendanceTemplateId: e.target.value }))
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                >
                  <option value="">Workspace Default Template</option>
                  {templates.map((t) => (
                    <option key={t._id || t.code} value={t._id || ""}>
                      {t.name} ({t.code})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>

        {/* Personal Details */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <User className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Personal Details</h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Date of Birth</label>
              <input
                type="date"
                value={form.personal.dob}
                onChange={(e) =>
                  setForm((f) => ({ ...f, personal: { ...f.personal, dob: e.target.value } }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Gender</label>
              <select
                value={form.personal.gender}
                onChange={(e) =>
                  setForm((f) => ({ ...f, personal: { ...f.personal, gender: e.target.value } }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              >
                <option value="">Select...</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Marital Status</label>
              <select
                value={form.personal.maritalStatus}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    personal: { ...f.personal, maritalStatus: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              >
                <option value="">Select...</option>
                <option value="single">Single</option>
                <option value="married">Married</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Blood Group</label>
              <input
                type="text"
                placeholder="e.g. O+"
                value={form.personal.bloodGroup}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    personal: { ...f.personal, bloodGroup: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Current Address</label>
              <input
                type="text"
                value={form.personal.currentAddress}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    personal: { ...f.personal, currentAddress: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Bank Details */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <CreditCard className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Bank Account Details</h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Account Holder Name</label>
              <input
                type="text"
                value={form.bankDetails.accountHolderName}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    bankDetails: { ...f.bankDetails, accountHolderName: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Bank Name</label>
              <input
                type="text"
                value={form.bankDetails.bankName}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    bankDetails: { ...f.bankDetails, bankName: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Account Number</label>
              <input
                type="text"
                value={form.bankDetails.accountNumber}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    bankDetails: { ...f.bankDetails, accountNumber: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">IFSC Code</label>
              <input
                type="text"
                value={form.bankDetails.ifscCode}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    bankDetails: { ...f.bankDetails, ifscCode: e.target.value.toUpperCase() },
                  }))
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs uppercase"
              />
            </div>
          </div>
        </div>

        {/* Statutory & Emergency Contact */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-border pb-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-bold text-foreground">Statutory IDs</h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["pan", "PAN"],
                  ["aadhaar", "Aadhaar"],
                  ["uan", "UAN"],
                  ["esic", "ESIC"],
                ] as const
              ).map(([k, lbl]) => (
                <div key={k}>
                  <label className="block text-xs font-semibold mb-1">{lbl}</label>
                  <input
                    type="text"
                    value={form.statutoryIds[k]}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        statutoryIds: { ...f.statutoryIds, [k]: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-border pb-2">
              <Phone className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-bold text-foreground">Emergency Contact</h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                placeholder="Name"
                value={form.emergencyContact.name}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    emergencyContact: { ...f.emergencyContact, name: e.target.value },
                  }))
                }
                className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Relationship"
                value={form.emergencyContact.relationship}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    emergencyContact: { ...f.emergencyContact, relationship: e.target.value },
                  }))
                }
                className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Phone"
                value={form.emergencyContact.phone}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    emergencyContact: { ...f.emergencyContact, phone: e.target.value },
                  }))
                }
                className="rounded-xl border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
          </div>
        </div>
      </div>
    </form>

    {showShiftTemplateModal && (
      <ShiftAttendanceTemplateModal
        workspaceId={workspaceId}
        employees={[employee]}
        templates={templates}
        currentTemplateId={employee.attendanceTemplateId}
        onClose={() => setShowShiftTemplateModal(false)}
      />
    )}
    </>
  );
}
