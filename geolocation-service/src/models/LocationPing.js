const mongoose = require('mongoose');

const locationPingSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    company_id: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    work_plan_id: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    accuracy: { type: Number, default: null },
    speed: { type: Number, default: null },
    heading: { type: Number, default: null },
    battery_level: { type: Number, default: null },
    source: {
      type: String,
      enum: ['live_tracking', 'attendance_in', 'attendance_out', 'visit_checkin', 'visit_checkout', 'manual_override'],
      default: 'live_tracking',
      index: true,
    },
    address: { type: String, trim: true, default: '' },
    place_id: { type: String, trim: true, default: '' },
    recorded_at: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

locationPingSchema.index({ user_id: 1, recorded_at: -1 });
// 90-day TTL on live pings
locationPingSchema.index({ recorded_at: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

module.exports = mongoose.models.LocationPing || mongoose.model('LocationPing', locationPingSchema);
