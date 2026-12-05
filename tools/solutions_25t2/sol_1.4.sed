/^\[(DEBUG|INFO)\]/d
s/^\[WARNING\]/[warning]/
s/^\[ERROR\]/[error]/
s/^\[CRITICAL\]/[critical]/
s/\(([0-9]{4})-([0-9]{2})-([0-9]{2}) ([0-9]{2}:[0-9]{2}:[0-9]{2})\)/(\4 \3-\2-\1)/
