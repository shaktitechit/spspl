const mongoose = require('mongoose');

const geofenceEventSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    target_type: { type: String, enum: ['visit', 'office'], default: 'visit' },
    target_id: { type: String, default: '' },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    target_lat: { type: Number, required: true },
    target_lng: { type: Number, required: true },
    distance_meters: { type: Number, required: true },
    within_tolerance: { type: Boolean, required: true },
    tolerance_meters: { type: Number, default: 200 },
    selfie_file_id: { type: String, default: null },
    location_source: { type: String, enum: ['gps', 'manual_override'], default: 'gps' },
  },
  { timestamps: true }
);

module.exports = mongoose.models.GeofenceEvent || mongoose.model('GeofenceEvent', geofenceEventSchema);
