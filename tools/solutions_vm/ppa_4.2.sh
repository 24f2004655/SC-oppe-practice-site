grep ",$pin," Pincode_info.csv | grep -oP '^[^,]*(?= Circle)|[^ ,]+(?= Division)' | paste -sd' '
