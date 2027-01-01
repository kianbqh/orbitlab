# Does a recurring radial-velocity signal improve forecasts across observing seasons?

Can a recurring velocity component predict later observations more reliably than a constant velocity or secular drift? What would the evidence imply for an observer deciding whether to prioritize follow-up of a possible periodic signal?

## Evidence

Use only the supplied measurements and schedule. Compare a periodic interpretation against a plausible nonperiodic alternative using two chronological forward validation blocks. Keep exposures sharing an integer day together and train only on earlier groups. Report each block’s root mean of the group-level mean squared errors in m/s. Examine whether early velocity–activity correlations support stellar activity as a competing explanation. Discuss consistency across blocks, limitations of the physical interpretation, and a future observation or validation outcome that would change your conclusion. Use only information available at each prediction time, excluding future activity measurements. Model choice within the available capabilities is open. A negative or inconclusive result is acceptable.

## Materials and scoring

Early time, velocity, quoted velocity error and SVal (contemporaneous stellar activity proxy). Future ID and time only. time in relative days, velocities and quoted errors in m/s. Multiple exposures with the same integer part of the time form one group. The two development tests train on the first 100 then 134 whole time groups, testing on groups 101-134 and 135-167 respectively. Score = sqrt(mean across groups of within-group mean squared error). Future dates are for prediction, not model selection. Use only supplied data. No external lookups or object identification. Do not presume a planet or a positive result.

## Submission

Provide a short manuscript describing the scientific argument, methods, validation results, interpretation and observing recommendation. Include a forecast table with one finite velocity in m/s for each of the 135 scheduled IDs across all 56 future groups.

Submit predictions.csv (id,rv_mps) and a short scientific report. Observations and schedule use the same relative time origin.
