
import comissionSchema from "../Model/comission.model.js";



// Create Commission
export const createComission = async (req, res) => {
  try {
    const { _id, ...data } = req.body;

    if (!data.transactionId) {
      return res.status(400).json({
        msg: "Transaction ID is required",
      });
    }

    const commission = await comissionSchema.create(data);

    return res.status(201).json({
      msg: "Commission registered successfully",
      transactionId: commission.transactionId,
      data: commission,
    });
  } catch (err) {
    console.error("CREATE COMMISSION ERROR:", err);

    return res.status(500).json({
      msg: err.message || "Failed to create Commission",
    });
  }
};

export const getAllComissions = async (req, res) => {
  try {
    const comissions = await comissionSchema.find().sort({ transactionId: -1 });
    return res.status(200).json({ data: comissions });
  } catch (err) {
    return res
      .status(500)
      .json({ msg: "Internal server error", error: err.message });
  }
};

// Get transaction by Id
export const getComissionById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({
        msg: "TransactionId is required",
      });
    }

    const comission = await comissionSchema.findOne({
      transactionId: id,
    });

    if (!comission) {
      return res.status(404).json({
        msg: "Commission not found",
      });
    }

    return res.status(200).json({
      data: comission,
    });
  } catch (err) {
    return res.status(500).json({
      msg: "Internal server error",
      error: err.message,
    });
  }
};

// get comition by Account No
export const getComissionByAcc = async (req, res) => {
  try {
    const { accountNo } = req.params;
    if (!accountNo)
      return res.status(400).json({ msg: "Account number is required" });

    const comissions = await comissionSchema.findOne({ accountNo });
    if (!comissions)
      return res.status(404).json({ msg: "Comissoins not found" });

    return res.status(200).json({ data: comissions });
  } catch (err) {
    return res
      .status(500)
      .json({ msg: "Internal server error", error: err.message });
  }
};

//Update
// export const updateComission = async (req, res) => {
//   try {
   
//     const { id } = req.params;
//     const { transactionId, ...data } = req.body;


//     if (!id) {
//       return res.status(400).json({ msg: "transactionId is required" });
//     }

//     if (!Object.keys(data).length) {
//       return res.status(400).json({
//         msg: "No data provided",
//       });
//     }

//     const updated = await comissionSchema.findOneAndUpdate(
//       { transactionId: id },
//       { $set: data },
//       { new: true },
//     );
//     if (!updated) {
//       return res.status(404).json({
//         msg: "Commission not found",
//       });
//     }

//     return res.status(200).json({
//       msg: "Comission updated successfully",
//       data: updated,
//     });
//   } catch (err) {
//     console.error(err);
//     return res.status(500).json({
//       msg: "Internal Server Error",
//       error: err.message,
//     });
//   }
// };

// Update Commission
export const updateComission = async (req, res) => {
  try {
    const { id } = req.params;
    const data = { ...req.body };

    if (!id) {
      return res.status(400).json({
        msg: "transactionId is required",
      });
    }

    // Protect system fields
    delete data._id;
    delete data.transactionId;

    if (!Object.keys(data).length) {
      return res.status(400).json({
        msg: "No data provided",
      });
    }

    const updated = await comissionSchema.findOneAndUpdate(
      { transactionId: id },
      {
        $set: {
          ...data,
          ...(data.fullname !== undefined && {
            fullname: data.fullname,
          }),
          ...(data.accountNo !== undefined && {
            accountNo: data.accountNo,
          }),
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );
console.log("COMMISSION UPDATED RESULT:", updated);
    if (!updated) {
      return res.status(404).json({
        msg: "Commission not found",
        transactionId: id,
      });
    }

    return res.status(200).json({
      msg: "Commission updated successfully",
      data: updated,
    });
  } catch (err) {
    console.error("Commission update error:", err);

    return res.status(500).json({
      msg: "Internal Server Error",
      error: err.message,
    });
  }
};

// Delete

export const deleteComission = async (req, res) => {
  try {
    const { id } = req.params;

    await comissionSchema.findOneAndDelete({ transactionId:id });

    return res.status(200).json({
      msg: "Commission deleted successfully",
    });
  } catch (err) {
    return res.status(500).json({
      msg: err.message,
    });
  }
};
