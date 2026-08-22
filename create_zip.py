import os
import zipfile

def create_zip():
    output_filename = "bharat_yatri_copy.zip"
    script_name = os.path.basename(__file__)
    exclude_dirs = {"node_modules", ".git", "__pycache__", "dist", ".next", ".venv"}
    
    print(f"Creating archive '{output_filename}'...")
    
    count = 0
    with zipfile.ZipFile(output_filename, "w", zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk("."):
            # Prune excluded directories
            dirs[:] = [d for d in dirs if d not in exclude_dirs]
            
            for file in files:
                if file == output_filename or file == script_name or file.endswith(".zip"):
                    continue
                file_path = os.path.join(root, file)
                arcname = os.path.relpath(file_path, ".")
                zipf.write(file_path, arcname)
                count += 1
                
    print(f"Done! Compressed {count} files into '{output_filename}'.")

if __name__ == "__main__":
    create_zip()
