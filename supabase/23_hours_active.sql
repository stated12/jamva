-- Run once. Vendors who saved a weekly schedule but never ticked 'Use this schedule' were shown open at night. Turn their saved schedule on.
update jm_restaurants set auto_hours = true where hours is not null and auto_hours = false;
