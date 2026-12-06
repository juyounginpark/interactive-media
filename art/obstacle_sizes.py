"""Display dimensions in the shared 960 x 540 view."""
def obstacle_size(spec, source_size):
    w, h = spec["width"], spec["height"]
    aspect = source_size[0] / source_size[1]
    if spec["group"] == "ceiling":
        # This image is the header. Clearance below it is a separate dimension.
        w=spec.get("artWidth", w)
        return w, min(40, round(w / aspect))
    if spec["id"] == "bollard":
        return min(16, round(h * aspect)), h
    if spec["group"] == "ground":
        return round(max(w, min(spec.get("artWidth", w * 1.22), h * aspect))), h
    return spec.get("artWidth", w), h
