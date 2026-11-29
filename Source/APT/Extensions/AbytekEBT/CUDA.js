
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { execFileSync } = require("child_process");


// Configuration
{
    APT.Extensions.AbytekEBT.GetCUDAComponents = function(CMakeInstance)
    {
        let Result = [
            "cuda_cccl",
            "cuda_crt",
            "cuda_cudart",
            "cuda_nvcc",
            "cuda_nvrtc",
            "cuda_nvtx",
            "cuda_cupti",
            "cuda_profiler_api",
            "libnvvm",
            "libcublas",
            "libcufft",
            "libcurand",
            "libcusolver",
            "libcusparse",
            "libnvjitlink",
            "libnvfatbin",
            "libnpp",
            "libnvjpeg",
        ];

        //
        if (
            (CMakeInstance.CMakeGenerator == APT.Extensions.CMake.E_Generator.VISUAL_STUDIO_2026)
            || (CMakeInstance.CMakeGenerator == APT.Extensions.CMake.E_Generator.VISUAL_STUDIO_2022)
        )
        {
            Result.push(`visual_studio_integration`);
        }

        return Result;
    }
}


// Platform
{
    APT.Extensions.AbytekEBT.GetCUDAPlatformForCMakeInstance = function(CMakeInstance)
    {
        const PlatformTags = APT.Common.ParsePlatformTags(CMakeInstance.Platform);
        const Arch = CMakeInstance.ProcessorArch;

        if (PlatformTags.includes(APT.Common.E_PlatformTag.WINDOWS))
        {
            if (Arch == APT.Common.E_ProcessorArch.X86_64)
            {
                return "windows-x86_64";
            }

            APT.FatalError("CUDA", `Unsupported Windows architecture: ${Arch}`);
        }

        if (
            PlatformTags.includes(APT.Common.E_PlatformTag.LINUX) ||
            PlatformTags.includes(APT.Common.E_PlatformTag.UNIX)
        )
        {
            if (Arch == APT.Common.E_ProcessorArch.X86_64)
            {
                return "linux-x86_64";
            }

            if (Arch == APT.Common.E_ProcessorArch.ARM_64)
            {
                return "linux-sbsa";
            }

            APT.FatalError("CUDA", `Unsupported Linux architecture: ${Arch}`);
        }

        APT.FatalError("CUDA", `Unsupported platform: ${CMakeInstance.Platform}`);
    }
}


// Download utilities
{
    APT.Extensions.AbytekEBT.DownloadCUDAFile = function(URL, OutputPath)
    {
        fs.mkdirSync(path.dirname(OutputPath), { recursive: true });

        const CurlExecutable =
            process.platform == "win32" ? "curl.exe" : "curl";

        execFileSync(
            CurlExecutable,
            [
                "--fail",
                "--location",
                "--silent",
                "--show-error",
                "--retry", "3",
                "--output", OutputPath,
                URL,
            ],
            { stdio: "inherit" }
        );

        if (!fs.existsSync(OutputPath))
        {
            throw new Error(`CUDA download failed: ${URL}`);
        }
    }

    APT.Extensions.AbytekEBT.CalculateCUDASHA256 = function(FilePath)
    {
        const Hash = crypto.createHash("sha256");
        const Data = fs.readFileSync(FilePath);

        return Hash.update(Data).digest("hex");
    }

    // APT.Extensions.AbytekEBT.ExtractCUDAArchive = function(
    //     ArchivePath,
    //     TargetDirectoryPath
    // )
    // {
    //     execFileSync(
    //         "tar",
    //         ["-xf", ArchivePath, "-C", TargetDirectoryPath],
    //         { stdio: "inherit" }
    //     );
    // }
    APT.Extensions.AbytekEBT.ExtractCUDAArchive = function(
        ArchivePath,
        TargetDirectoryPath
    )
    {
        const ExtractDirectory = `${ArchivePath}.extract`;

        fs.rmSync(ExtractDirectory, {
            recursive: true,
            force: true,
        });

        fs.mkdirSync(ExtractDirectory, {
            recursive: true,
        });

        try
        {
            // Extract package
            execFileSync(
                "tar",
                [
                    "-xf",
                    ArchivePath,
                    "-C",
                    ExtractDirectory,
                ],
                { stdio: "inherit" }
            );

            // Find package root
            let SourceDirectory = ExtractDirectory;

            const Entries = fs.readdirSync(SourceDirectory);

            if (
                Entries.length == 1 &&
                fs.statSync(path.join(SourceDirectory, Entries[0])).isDirectory()
            )
            {
                SourceDirectory = path.join(SourceDirectory, Entries[0]);
            }

            // Merge package contents into CUDA root
            fs.cpSync(
                SourceDirectory,
                TargetDirectoryPath,
                {
                    recursive: true,
                    force: true,
                }
            );
        }
        finally
        {
            fs.rmSync(ExtractDirectory, {
                recursive: true,
                force: true,
            });
        }
    }
}


// Prepare CUDA Toolkit
{
    APT.Extensions.AbytekEBT.PrepareCUDA = function(Options)
    {
        const {
            CMakeInstance,
            Version,
            TargetDirectoryPath,
        } = Options;

        APT.Common.Assert(CMakeInstance, "Invalid CUDA CMakeInstance");
        APT.Common.Assert(Version, "Invalid CUDA Version");
        APT.Common.Assert(TargetDirectoryPath, "Invalid CUDA TargetDirectoryPath");

        const Platform =
            APT.Extensions.AbytekEBT.GetCUDAPlatformForCMakeInstance(CMakeInstance);

        const Target = path.resolve(TargetDirectoryPath);
        const TempDirectory = path.join(Target, ".cuda-download");

        const CompilerPath = path.join(
            Target,
            "bin",
            Platform.startsWith("windows") ? "nvcc.exe" : "nvcc"
        );

        const MarkerPath = path.join(
            Target,
            `.cuda-ready-${Version}-${Platform}.json`
        );

        fs.mkdirSync(Target, { recursive: true });

        // Already prepared
        if (
            fs.existsSync(MarkerPath) &&
            fs.existsSync(CompilerPath)
        )
        {
            return Target;
        }

        fs.mkdirSync(TempDirectory, { recursive: true });

        try
        {
            // Download manifest
            const ManifestURL =
                `https://developer.download.nvidia.com/compute/cuda/redist/redistrib_${Version}.json`;

            const ManifestPath = path.join(
                TempDirectory,
                "redistrib.json"
            );

            APT.Extensions.AbytekEBT.DownloadCUDAFile(
                ManifestURL,
                ManifestPath
            );

            const Manifest = JSON.parse(
                fs.readFileSync(ManifestPath, "utf8")
            );

            // Resolve components
            const Packages = APT.Extensions.AbytekEBT.GetCUDAComponents(CMakeInstance).map(
                ComponentName =>
                {
                    const Archive = Manifest[ComponentName]?.[Platform];

                    if (!Archive?.relative_path || !Archive?.sha256)
                    {
                        throw new Error(
                            `CUDA component unavailable: ${ComponentName} (${Platform}, ${Version})`
                        );
                    }

                    return {
                        Name: ComponentName,
                        URL:
                            "https://developer.download.nvidia.com/compute/cuda/redist/" +
                            Archive.relative_path,
                        SHA256: Archive.sha256,
                        FileName: path.basename(Archive.relative_path),
                    };
                }
            );

            // Download and verify
            for (const Package of Packages)
            {
                const ArchivePath = path.join(
                    TempDirectory,
                    Package.FileName
                );

                APT.Log("CUDA", `Downloading ${Package.Name}`);

                APT.Extensions.AbytekEBT.DownloadCUDAFile(
                    Package.URL,
                    ArchivePath
                );

                const ActualSHA256 =
                    APT.Extensions.AbytekEBT.CalculateCUDASHA256(
                        ArchivePath
                    );

                if (
                    ActualSHA256.toLowerCase() !=
                    Package.SHA256.toLowerCase()
                )
                {
                    throw new Error(
                        `CUDA SHA256 mismatch: ${Package.Name}`
                    );
                }

                Package.ArchivePath = ArchivePath;
            }

            // Extract all components
            for (const Package of Packages)
            {
                APT.Log("CUDA", `Extracting ${Package.Name}`);

                APT.Extensions.AbytekEBT.ExtractCUDAArchive(
                    Package.ArchivePath,
                    Target
                );
            }

            if (!fs.existsSync(CompilerPath))
            {
                throw new Error(`CUDA NVCC not found: ${CompilerPath}`);
            }

            // Post prepare after extaction
            {
                // visual studio integration fix
                if (
                    (CMakeInstance.CMakeGenerator == APT.Extensions.CMake.E_Generator.VISUAL_STUDIO_2026)
                    || (CMakeInstance.CMakeGenerator == APT.Extensions.CMake.E_Generator.VISUAL_STUDIO_2022)
                )
                {
                    fs.cpSync(
                        `${Target}/visual_studio_integration`,
                        `${Target}/extras/visual_studio_integration`,
                        {
                            recursive: true,
                        }
                    );
                }
            }

            // Write completion marker
            APT.Common.SmartWriteFile(
                MarkerPath,
                JSON.stringify({
                    Version,
                    Platform,
                    Components: APT.Extensions.AbytekEBT.GetCUDAComponents(CMakeInstance),
                }, null, 4)
            );

            return Target;
        }
        finally
        {
            fs.rmSync(TempDirectory, {
                recursive: true,
                force: true,
            });
        }
    }
}


// CMake arguments
{
    APT.Extensions.AbytekEBT.CalculateCUDACMakeArguments = function(Options)
    {
        const {
            CMakeInstance,
            TargetDirectoryPath,
            Version,
        } = Options;

        const PlatformTags =
            APT.Common.ParsePlatformTags(CMakeInstance.Platform);

        const CompilerPath = path.join(
            TargetDirectoryPath,
            "bin",
            PlatformTags.includes(APT.Common.E_PlatformTag.WINDOWS)
                ? "nvcc.exe"
                : "nvcc"
        );

        let Result = [
            `-DABYTEK_ENABLE_CUDA=ON`,
            `-DABYTEK_CUDA_VERSION=${APT.Common.ToCLIArgument(Version)}`,
            `-DABYTEK_CUDA_ROOT=${APT.Common.ToCLIArgument(TargetDirectoryPath)}`,
            `-DCMAKE_CUDA_COMPILER:FILEPATH=${APT.Common.ToCLIArgument(CompilerPath)}`,
            `-DCUDAToolkit_ROOT:PATH=${APT.Common.ToCLIArgument(TargetDirectoryPath)}`,
        ];

        //
        if (
            (CMakeInstance.CMakeGenerator == APT.Extensions.CMake.E_Generator.VISUAL_STUDIO_2026)
            || (CMakeInstance.CMakeGenerator == APT.Extensions.CMake.E_Generator.VISUAL_STUDIO_2022)
        )
        {
            Result.push(`-T`);
            Result.push(`cuda=${APT.Common.ToCLIArgument(TargetDirectoryPath)}`);
        }

        return Result;
    }
}


// Main function
{
    APT.Extensions.AbytekEBT.SetupCUDA = function(SetupOptions, CMakeOptions)
    {
        const {
            CMakeInstance,
            Version,
            TargetDirectoryPath,
        } = SetupOptions;

        const CUDARoot =
            APT.Extensions.AbytekEBT.PrepareCUDA({
                CMakeInstance,
                Version,
                TargetDirectoryPath,
            });

        CMakeOptions.ExtraArguments =
            CMakeOptions.ExtraArguments.concat(
                APT.Extensions.AbytekEBT.CalculateCUDACMakeArguments({
                    CMakeInstance,
                    TargetDirectoryPath: CUDARoot,
                    Version,
                })
            );

        return CUDARoot;
    }
}
