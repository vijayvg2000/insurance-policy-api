
const express = require("express");
const router = express.Router();

const {
    searchPoliciesByUsername,
    getAggregatedPoliciesByUser
} = require("../controllers/policyController");

router.get("/search", searchPoliciesByUsername);

router.get("/aggregate", getAggregatedPoliciesByUser);

module.exports = router;
