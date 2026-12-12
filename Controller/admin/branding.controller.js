import brandingModel from "../../Model/branding.model.js";

import {
  uploadToS3,
  deleteFromS3,
  getS3FileUrl,
} from "../../services/s3Service.js";

// Check whether a stored logo value is an S3 object key.
// Older records may contain local paths such as /logoUpload/logo.png.
const isS3Logo = (logo) => {
  return (
    typeof logo === "string" &&
    logo.length > 0 &&
    !logo.startsWith("/") &&
    !logo.startsWith("http://") &&
    !logo.startsWith("https://")
  );
};

// CREATE BRANDING
export const create = async (req, res) => {
  let uploadedKey = null;

  try {
    const data = {
      ...req.body,
      branch: req.user.branch,
    };
    const existingBranding = await brandingModel.findOne({
      branch: data.branch,
    });

    if (existingBranding) {
      return res.status(400).json({
        success: false,
        msg: "Branding already exists for this Branch",
      });
    }

    let logo = null;

    if (req.file) {
      const uploaded = await uploadToS3(req.file, "branding");
      logo = uploaded.key;
      uploadedKey = uploaded.key;
    }

    const newBranding = await brandingModel.create({
      ...data,
      logo,
    });

    const result = newBranding.toObject();

    result.logoUrl = isS3Logo(result.logo)
      ? await getS3FileUrl(result.logo)
      : result.logo;

    return res.status(201).json({
      success: true,
      msg: "Branding saved successfully",
      data: result,
    });
  } catch (err) {
    // Clean up uploaded file if saving the record failed
    if (uploadedKey) {
      try {
        await deleteFromS3(uploadedKey);
      } catch (deleteError) {
        console.error("S3 cleanup error:", deleteError.message);
      }
    }

    console.error("Branding create error:", err);

    return res.status(500).json({
      success: false,
      msg: "Unable to save Branding",
      error: err.message,
    });
  }
};

// UPDATE BRANDING
export const update = async (req, res) => {
  let newLogoKey = null;

  try {
    const { id } = req.params;

    const existingBrand = await brandingModel.findOne({
      _id: id,
      branch: req.user.branch,
    });

    if (!existingBrand) {
      return res.status(404).json({
        success: false,
        msg: "Branding not found",
      });
    }

   const data = { ...req.body };

// Protect system fields
delete data.logo;
delete data.branch;

    if (req.file) {
      const uploaded = await uploadToS3(req.file, "branding");

      data.logo = uploaded.key;
      newLogoKey = uploaded.key;
    }

    const updated = await brandingModel.findOneAndUpdate(
      { _id: id, branch: req.user.branch },
      { $set: data },
      {
        new: true,
        runValidators: true,
      },
    );

    // Delete old S3 logo only after MongoDB update succeeds
    if (
      req.file &&
      isS3Logo(existingBrand.logo) &&
      existingBrand.logo !== newLogoKey
    ) {
      try {
        await deleteFromS3(existingBrand.logo);
      } catch (deleteError) {
        console.error("Old Branding logo delete error:", deleteError.message);
      }
    }

    const result = updated.toObject();

    result.logoUrl = isS3Logo(result.logo)
      ? await getS3FileUrl(result.logo)
      : result.logo;

    return res.status(200).json({
      success: true,
      msg: "Branding updated successfully",
      data: result,
    });
  } catch (err) {
    // Clean up newly uploaded file if the update failed
    if (newLogoKey) {
      try {
        await deleteFromS3(newLogoKey);
      } catch (deleteError) {
        console.error("S3 cleanup error:", deleteError.message);
      }
    }

    console.error("Branding update error:", err);

    return res.status(500).json({
      success: false,
      msg: "Unable to update Branding",
      error: err.message,
    });
  }
};

// DELETE BRANDING
export const remove = async (req, res) => {
  try {
    const { id } = req.params;

    const existingBrand = await brandingModel.findOne({
      _id: id,
      branch: req.user.branch,
    });

    if (!existingBrand) {
      return res.status(404).json({
        success: false,
        msg: "Branding not found",
      });
    }

   await brandingModel.findOneAndDelete({
  _id: id,
  branch: req.user.branch,
});

    // Delete from S3 only if the logo is an S3 key
    if (isS3Logo(existingBrand.logo)) {
      try {
        await deleteFromS3(existingBrand.logo);
      } catch (deleteError) {
        console.error("Branding S3 delete error:", deleteError.message);
      }
    }

    return res.status(200).json({
      success: true,
      msg: "Branding deleted successfully",
    });
  } catch (err) {
    console.error("Branding delete error:", err);

    return res.status(500).json({
      success: false,
      msg: "Unable to delete Branding",
      error: err.message,
    });
  }
};

// READ BRANDING
export const read = async (req, res) => {
  try {
    const records = await brandingModel
  .find({ branch: req.user.branch })
  .sort({ createdAt: -1 });

    const data = await Promise.all(
      records.map(async (record) => {
        const result = record.toObject();

        if (isS3Logo(result.logo)) {
          result.logoUrl = await getS3FileUrl(result.logo);
        } else {
          // Keep existing local logo paths working
          result.logoUrl = result.logo;
        }

        return result;
      }),
    );

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    console.error("Branding read error:", err);

    return res.status(500).json({
      success: false,
      msg: "Unable to fetch Branding",
      error: err.message,
    });
  }
};
