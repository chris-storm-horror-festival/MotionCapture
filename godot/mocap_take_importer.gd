extends RefCounted
class_name MocapTakeImporter
## Use only with the same rest rig. Prefer GLB if imported axes differ.
static func load_take(path: String, skeleton: Skeleton3D, animation_root: Node) -> Animation:
	if not FileAccess.file_exists(path) or not is_instance_valid(skeleton) or not is_instance_valid(animation_root):
		push_error("MoCap: Missing file or rig.")
		return null
	var data = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not data is Dictionary or data.get("format") != "kreiskicker-mocap-v1":
		return null
	var names: Array = data.get("bones", [])
	var rest: Array = data.get("rest", [])
	var frames: Array = data.get("frames", [])
	if frames.is_empty() or names.is_empty() or rest.size() != names.size():
		return null
	var indexes: Array[int] = []
	for i in range(names.size()):
		var original := String(names[i])
		var bone := skeleton.find_bone(original)
		if bone < 0:
			bone = skeleton.find_bone(original.replace(":", "_"))
		if bone < 0 or indexes.has(bone):
			push_error("MoCap: Missing or duplicate bone: " + original)
			return null
		var q: Array = rest[i].get("rotation", [])
		var p: Array = rest[i].get("position", [])
		if q.size() != 4 or p.size() != 3:
			return null
		var source_rest := Quaternion(float(q[0]), float(q[1]), float(q[2]), float(q[3])).normalized()
		var source_pos := Vector3(float(p[0]), float(p[1]), float(p[2]))
		var target_rest := skeleton.get_bone_rest(bone)
		if absf(source_rest.dot(target_rest.basis.orthonormalized().get_rotation_quaternion())) < 0.999 or source_pos.distance_to(target_rest.origin) > 0.005:
			push_error("MoCap: Rest mismatch at " + original + ". Import animated GLB.")
			return null
		indexes.append(bone)
	var animation := Animation.new()
	animation.resource_name = String(data.get("name", "MoCap"))
	animation.length = maxf(1.0 / maxf(float(data.get("fps", 30)), 1.0), float(frames[-1]["t"]))
	animation.loop_mode = Animation.LOOP_LINEAR if data.get("loop", false) else Animation.LOOP_NONE
	var base := String(animation_root.get_path_to(skeleton))
	for i in range(indexes.size()):
		var track := animation.add_track(Animation.TYPE_ROTATION_3D)
		animation.track_set_path(track, NodePath(base + ":" + skeleton.get_bone_name(indexes[i])))
		for f in frames:
			var q: Array = f["q"][i]
			animation.rotation_track_insert_key(track, float(f["t"]), Quaternion(float(q[0]), float(q[1]), float(q[2]), float(q[3])).normalized())
	return animation
