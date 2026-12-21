#!/bin/bash

# Delete the link to the binary
if type update-alternatives >/dev/null 2>&1; then
    update-alternatives --remove '${executable}' '/usr/bin/${executable}'
else
    rm -f '/usr/bin/${executable}'
fi

# Remove Hourmark's AppArmor profile when the app is removed (not when it's being upgraded).
if [ "$1" = "remove" ] || [ "$1" = "purge" ]; then
    if [ -f /etc/apparmor.d/hourmark ]; then
        hash apparmor_parser 2>/dev/null && apparmor_parser -R /etc/apparmor.d/hourmark 2>/dev/null || true
        rm -f /etc/apparmor.d/hourmark
    fi
fi
