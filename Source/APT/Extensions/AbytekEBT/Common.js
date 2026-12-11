
const path = require("path");
const fs = require("fs");
const Ajv = require("ajv");


// Environment
{
    APT.Extensions.AbytekEBT.E_Environment = {
        DEVELOPMENT: "Development", 
        DEVELOPMENT_MAX_OPTIMIZED: "DevelopmentMaxOptimized", 
        COOKED: "Cooked",
        COOKED_MAX_OPTIMIZED: "CookedMaxOptimized",
    }
    APT.Extensions.AbytekEBT.GetDefaultEnvironmentForPlatformTags = function(PlatformTags)
    {
        if (PlatformTags == null)
        {
            PlatformTags = APT.Common.GetHostPlatformTags();
        }
        if (PlatformTags.includes(APT.Common.E_PlatformTag.WINDOWS))
        {
            return APT.Extensions.AbytekEBT.E_Environment.DEVELOPMENT;
        }
        if (PlatformTags.includes(APT.Common.E_PlatformTag.MACOS))
        {
            return APT.Extensions.AbytekEBT.E_Environment.DEVELOPMENT;
        }
        if (PlatformTags.includes(APT.Common.E_PlatformTag.ANDROID))
        {
            return APT.Extensions.AbytekEBT.E_Environment.COOKED;
        }
        APT.FatalError("APT", `Unknown platform tags: ${PlatformTags}`);
    }

    APT.Extensions.AbytekEBT.GetApplicationTargetName = function(ApplicationName, Environment = null)
    {
        if (
            (Environment == APT.Extensions.AbytekEBT.E_Environment.COOKED)
            || (Environment == APT.Extensions.AbytekEBT.E_Environment.COOKED_MAX_OPTIMIZED)
        )
        {
            return `${ApplicationName}.CookedExecutable`;
        }
        return `${ApplicationName}.DevelopmentExecutable`;
    }
}


// ProcessorArch
{
    APT.Extensions.AbytekEBT.GetDefaultProcessorArchsForPlatformTags = function(PlatformTags)
    {
        // WebAssembly
        if (PlatformTags.includes(APT.Common.E_PlatformTag.EMSCRIPTEN) || PlatformTags.includes(APT.Common.E_PlatformTag.WEB))
        {
            return [ APT.Common.E_ProcessorArch.WASM ];
        }

        // Mobile ARM
        if (PlatformTags.includes(APT.Common.E_PlatformTag.IOS))
        {
            return [ APT.Common.E_ProcessorArch.ARM_64 ];
        }
        if (PlatformTags.includes(APT.Common.E_PlatformTag.ANDROID))
        {
            return [ APT.Common.E_ProcessorArch.ARM_64 ];
        }

        // Desktop Linux/macOS
        if (PlatformTags.includes(APT.Common.E_PlatformTag.MACOS) ||
            PlatformTags.includes(APT.Common.E_PlatformTag.LINUX) ||
            PlatformTags.includes(APT.Common.E_PlatformTag.UNIX))
        {
            return [ APT.Common.E_ProcessorArch.X86_64 ];
        }

        // Windows
        if (PlatformTags.includes(APT.Common.E_PlatformTag.WINDOWS))
        {
            return [ APT.Common.E_ProcessorArch.X86_64 ];
        }

        APT.FatalError("APT", `Cannot resolve processor arch from platform tags: ${PlatformTags}`);
    }
}


// Instance Params
{
    APT.Extensions.AbytekEBT.ValidateProjectInstanceParams = function(InstanceParams)
    {
        const ajv = new Ajv();
        const Schema = {
            type: "object",
            properties: {
                Environment: {
                    type: "string"
                },
                Platform: {
                    type: "string"
                },
                Editor: {
                    type: "string"
                },
                CMakeGenerator: {
                    type: "string"
                },
                CMakeConfig: {
                    type: "string"
                },
                ProcessorArchs: {
                    type: "array",
                    items: {
                        type: "string"
                    }
                }
            },
            additionalProperties: false,
            required: [
                "Environment",
                "Platform",
                "CMakeGenerator",
                "CMakeConfig",
                "ProcessorArchs",
            ]
        };
        const Validator = ajv.compile(Schema);

        let Result = {
            Status: true,
            Errors: []
        };
        
        if (!Validator(InstanceParams)) 
        {
            Result.Status = false;
            Result.Errors.push({
                Message: "Invalid syntax",
                ChildErrors: Validator.errors
            });
            return Result;
        }

        if (InstanceParams.CMakeConfig == APT.Extensions.CMake.E_Config.AUTO)
        {
            Result.Status = false;
            Result.Errors.push({
                Message: "APT.Extensions.CMake.E_Config.AUTO is not allowed",
                ChildErrors: []
            });
            return Result;
        };
        for (let ProcessorArch of InstanceParams.ProcessorArchs)
        {
            if (ProcessorArch == APT.Common.E_ProcessorArch.AUTO)
            {
                Result.Status = false;
                Result.Errors.push({
                    Message: "APT.Common.E_ProcessorArch.AUTO is not allowed",
                    ChildErrors: []
                });
                return Result;
            };
        }
        return Result;
    }
    APT.Extensions.AbytekEBT.FinalizeProjectInstanceParams = function(InstanceParams)
    {
        let Validation = APT.Extensions.AbytekEBT.ValidateProjectInstanceParams(InstanceParams);
        APT.Common.Assert(Validation.Status, APT.Common.NiceJSONStringify(Validation));
        let Result = APT.Common.SimpleDeepCopy(InstanceParams);
        return Result;
    }
}


// CMake Instance
{
    APT.Extensions.AbytekEBT.ValidateCMakeInstanceParams = function(CMakeInstanceParams)
    {
        const ajv = new Ajv();
        const Schema = {
            type: "object",
            properties: {
                ProjectInstanceParams: {
                    type: "object"
                },
                ProcessorArch: {
                    type: "string"
                }
            },
            additionalProperties: false,
            required: [
                "ProjectInstanceParams",
                "ProcessorArch"
            ]
        };
        const Validator = ajv.compile(Schema);

        let Result = {
            Status: true,
            Errors: []
        };
        
        if (!Validator(CMakeInstanceParams)) 
        {
            Result.Status = false;
            Result.Errors.push({
                Message: "Invalid syntax",
                ChildErrors: Validator.errors
            });
            return Result;
        }

        if (CMakeInstanceParams.ProcessorArch == APT.Common.E_ProcessorArch.AUTO)
        {
            Result.Status = false;
            Result.Errors.push({
                Message: "APT.Common.E_ProcessorArch.AUTO is not allowed",
                ChildErrors: []
            });
            return Result;
        };
        return Result;
    }
    APT.Extensions.AbytekEBT.FinalizeCMakeInstanceParams = function(CMakeInstanceParams)
    {
        let Validation = APT.Extensions.AbytekEBT.ValidateCMakeInstanceParams(CMakeInstanceParams);
        let Result = APT.Common.SimpleDeepCopy(CMakeInstanceParams);
        return Result;
    }
    APT.Extensions.AbytekEBT.ValidateCMakeInstanceQuery = function(CMakeInstanceQuery)
    {
        const ajv = new Ajv();
        const Schema = {
            type: "object",
            properties: {
                ProcessorArch: {
                    type: "array",
                    items: {
                        type: "string"
                    }
                }
            },
            additionalProperties: false,
        };
        const Validator = ajv.compile(Schema);

        let Result = {
            Status: true,
            Errors: []
        };
        
        if (!Validator(CMakeInstanceQuery)) 
        {
            Result.Status = false;
            Result.Errors.push({
                Message: "Invalid syntax",
                ChildErrors: Validator.errors
            });
            return Result;
        }

        for (let ProcessorArch of CMakeInstanceQuery.ProcessorArchs)
        {
            if (ProcessorArch == APT.Common.E_ProcessorArch.AUTO)
            {
                Result.Status = false;
                Result.Errors.push({
                    Message: "APT.Common.E_ProcessorArch.AUTO is not allowed",
                    ChildErrors: []
                });
                return Result;
            };
        }
        return Result;
    }
    APT.Extensions.AbytekEBT.FinalizeCMakeInstanceQuery = function(CMakeInstanceQuery)
    {
        let Validation = APT.Extensions.AbytekEBT.ValidateCMakeInstanceQuery(CMakeInstanceQuery);
        let Result = APT.Common.SimpleDeepCopy(CMakeInstanceQuery);
        return Result;
    }
    APT.Extensions.AbytekEBT.F_CMakeInstance = class
    {
        constructor(Params)
        {
            let Validation = APT.Extensions.AbytekEBT.ValidateCMakeInstanceParams(Params);
            APT.Common.Assert(Validation.Status, APT.Common.NiceJSONStringify(Validation));

            this.Environment = Params.ProjectInstanceParams.Environment;
            this.Platform = Params.ProjectInstanceParams.Platform;
            this.CMakeGenerator = Params.ProjectInstanceParams.CMakeGenerator;
            this.CMakeConfig = Params.ProjectInstanceParams.CMakeConfig;
            this.ProcessorArch = Params.ProcessorArch;
        }
    }
}


// Scope Instance
{
    APT.Extensions.AbytekEBT.F_ProjectInstance = class
    {
        constructor(Params)
        {
            let Validation = APT.Extensions.AbytekEBT.ValidateProjectInstanceParams(Params);
            APT.Common.Assert(Validation.Status, APT.Common.NiceJSONStringify(Validation));

            this.Environment = Params.Environment;
            this.Platform = Params.Platform;
            this.CMakeGenerator = Params.CMakeGenerator;
            this.CMakeConfig = Params.CMakeConfig;
            this.ProcessorArchs = Params.ProcessorArchs;

            // Generate processor archs
            this.CMakeInstances = [];
            for (let ProcessorArch of this.ProcessorArchs)
            {
                this.CMakeInstances.push(
                    new APT.Extensions.AbytekEBT.F_CMakeInstance(
                        APT.Extensions.AbytekEBT.FinalizeCMakeInstanceParams({
                            ProjectInstanceParams: Params,
                            ProcessorArch
                        })
                    )
                );
            }
        }

        FindCMakeInstances(Query)
        {
            let FinalizedQuery = APT.Extensions.AbytekEBT.FinalizeCMakeInstanceQuery(Query);
            let Result = [];
            for (let CMakeInstance of this.CMakeInstances)
            {
                if ("ProcessorArchs" in Query)
                {
                    if (!Query.ProcessorArchs.includes(CMakeInstance.ProcessorArch))
                    {
                        continue;
                    }
                }
                Result.push(CMakeInstance);
            }
            return Result;
        }
    }
}


// Signature
{
    APT.Extensions.AbytekEBT.GetSignatureDataKeys = function()
    {
        return [
            "AbytekEBT.Environment",
            "AbytekEBT.Platform",
            "AbytekEBT.CMakeGenerator",
            "AbytekEBT.CMakeConfig",
            "AbytekEBT.ProcessorArchs",
        ];
    }
    APT.Extensions.AbytekEBT.CalculateProjectSignature = function(ProjectInstance)
    {
        return [ 
            ProjectInstance.Environment,
            ProjectInstance.Platform,
            ProjectInstance.CMakeGenerator,
            ProjectInstance.CMakeConfig,
            ProjectInstance.ProcessorArchs.sort().join("."),
        ].join('-');
    }
    APT.Extensions.AbytekEBT.CalculateCMakeSignature = function(CMakeInstance)
    {
        return [ 
            CMakeInstance.Environment,
            CMakeInstance.Platform,
            CMakeInstance.CMakeGenerator,
            CMakeInstance.CMakeConfig,
            CMakeInstance.ProcessorArch,
        ].join('-');
    }
}


// Prepare signature
APT.Extensions.AbytekEBT.PrepareSignature = function(Scope)
{
    let Platform = Scope.GetOrAdd(
        "AbytekEBT.Platform", 
        APT.Common.GetHostPlatform()
    );
    let PlatformTags = APT.Common.ParsePlatformTags(Platform);
    let Environment = Scope.GetOrAdd(
        "AbytekEBT.Environment", 
        APT.Extensions.AbytekEBT.GetDefaultEnvironmentForPlatformTags(PlatformTags)
    );
    let CMakeGenerator = Scope.GetOrAdd(
        "AbytekEBT.CMakeGenerator", 
        APT.Extensions.CMake.GetDefaultGeneratorForPlatformTags(PlatformTags)
    );
    let CMakeConfig = Scope.GetOrAdd(
        "AbytekEBT.CMakeConfig", 
        APT.Extensions.CMake.GetDefaultConfig()
    );
    let ProcessorArchs = Scope.GetOrAdd(
        "AbytekEBT.ProcessorArchs", 
        APT.Extensions.AbytekEBT.GetDefaultProcessorArchsForPlatformTags(PlatformTags)
    );

    let ProjectInstanceParams = Scope.TransferSignature(
        "AbytekEBT.ProjectInstanceParams", 
        APT.Extensions.AbytekEBT.FinalizeProjectInstanceParams({
            Environment,
            Platform,
            CMakeGenerator,
            CMakeConfig,
            ProcessorArchs
        })
    );
}
APT.Extensions.AbytekEBT.PrepareProjectInstance = function(Scope)
{
    const ProjectInstanceParams = Scope.Get("AbytekEBT.ProjectInstanceParams");
    const ProjectInstance = Scope.SetPublic(
        "AbytekEBT.ProjectInstance",
        new APT.Extensions.AbytekEBT.F_ProjectInstance(ProjectInstanceParams)
    );
}

// Build Directory
{
    APT.Extensions.AbytekEBT.CalculateBuildDirectory = function(EntryDirectory)
    {
        return path.join(EntryDirectory, "Build");
    }
    APT.Extensions.AbytekEBT.EnsureBuildDirectory = function(EntryDirectory)
    {
        const Path = APT.Extensions.AbytekEBT.CalculateBuildDirectory(EntryDirectory);
        fs.mkdirSync(Path, { recursive: true });
        return Path;
    }
}


// CMake Build Directory
{
    APT.Extensions.AbytekEBT.CalculateCMakeBuildDirectoryConfig = function(
        EntryDirectory,
        CMakeInstance
    )
    {
        APT.Common.Assert(EntryDirectory, "Invalid entry directory");
        APT.Common.Assert(CMakeInstance, "Invalid cmake instance");
        
        const BuildDirectory = APT.Extensions.AbytekEBT.CalculateBuildDirectory(EntryDirectory);
        const CMakeSignature = APT.Extensions.AbytekEBT.CalculateCMakeSignature(CMakeInstance);

        function ShortHash(str) 
        {
            let hash = 0x811c9dc5;

            for (let i = 0; i < str.length; i++) {
                hash ^= str.charCodeAt(i);
                hash = Math.imul(hash, 0x01000193);
            }

            // unsigned 32-bit
            hash >>>= 0;

            // base36 + lấy 4 ký tự
            return hash.toString(36).slice(0, 4);
        }
        const CMakeSignatureHash = ShortHash(CMakeSignature);

        return {
            Directory: path.join(BuildDirectory, CMakeSignatureHash),
            CMakeSignatureHashFile: path.join(
                BuildDirectory,
                `CMakeBuildDirectorySignatureHash-${CMakeSignature}.txt`
            ),
            CMakeSignature,
            CMakeSignatureHash,
        };
    }
    APT.Extensions.AbytekEBT.GenerateCMakeBuildDirectorySignatureFiles = function(Scope)
    {
        let ProjectInstance = Scope.Data.Get("AbytekEBT.ProjectInstance");

        for (let CMakeInstance of ProjectInstance.CMakeInstances)
        {
            const CMakeBuildDirectoryConfig = APT.Extensions.AbytekEBT.CalculateCMakeBuildDirectoryConfig(
                Scope.EntryDirectory,
                CMakeInstance
            );
            APT.Common.SmartWriteFile(
                CMakeBuildDirectoryConfig.CMakeSignatureHashFile, 
                CMakeBuildDirectoryConfig.CMakeSignatureHash
            );
        }
    }
}


// Engine Path File
{
    APT.Extensions.AbytekEBT.CalculateEnginePathFileName = function(ProjectInstance)
    {
        return "AbytekEnginePath-" + APT.Extensions.AbytekEBT.CalculateProjectSignature(ProjectInstance) + ".txt";
    }
    APT.Extensions.AbytekEBT.CalculateEnginePathFile = function(EntryDirectory, ProjectInstance)
    {
        return path.join(
            APT.Extensions.AbytekEBT.CalculateBuildDirectory(EntryDirectory),
            APT.Extensions.AbytekEBT.CalculateEnginePathFileName(ProjectInstance)
        );
    }
    APT.Extensions.AbytekEBT.GenerateEnginePathFile = function(Scope)
    {
        APT.Log("APT", `Generating engine path file, entry directory: ${Scope.EntryDirectory}`);

        let ProjectInstance = Scope.Data.Get("AbytekEBT.ProjectInstance");
        let EngineScope = Scope.Data.Get("AbytekEBT.Engine");

        const EnginePathFile = APT.Extensions.AbytekEBT.CalculateEnginePathFile(Scope.EntryDirectory, ProjectInstance);
        APT.Extensions.AbytekEBT.EnsureBuildDirectory(Scope.EntryDirectory);
        
        APT.Common.SmartWriteFile(EnginePathFile, EngineScope.EntryDirectory.replaceAll("\\", "/"));

        APT.Log("APT", `Generated engine path file at: ${EnginePathFile}`);
    }
}


// CMakeLists.txt & CMake Configure
{
    APT.Extensions.AbytekEBT.CalculateCMakeListsFile = function(EntryDirectory)
    {
        return path.join(EntryDirectory, "CMakeLists.txt");
    }
    APT.Extensions.AbytekEBT.GenerateAddPackagesCMakeFiles = function(Scope)
    {
        const ProjectInstance = Scope.Get("AbytekEBT.ProjectInstance");
        const CMakeInstances = ProjectInstance.CMakeInstances;

        for (const CMakeInstance of CMakeInstances)
        {
            const CMakeBuildDirectoryConfig = APT.Extensions.AbytekEBT.CalculateCMakeBuildDirectoryConfig(
                Scope.EntryDirectory,
                CMakeInstance
            );

            let PackageAddSubdirectoriesCMake = "";
            for (const Package of Scope.Get("AbytekEBT.Packages"))
            {
                const PackageName = Package.Get("AbytekEBT.Name");
                PackageAddSubdirectoriesCMake += `
                    add_subdirectory("${Package.EntryDirectory.replaceAll("\\", "/")}" "${Package.EntryDirectory.replaceAll("\\", "/")}/Build/${CMakeBuildDirectoryConfig.CMakeSignatureHash}")
                `;
            }

            const AddPackagesCMakeFile = path.join(
                CMakeBuildDirectoryConfig.Directory,
                "AbytekEBT", 
                "AddPackages.cmake"
            );
            fs.mkdirSync(path.dirname(AddPackagesCMakeFile), { recursive: true });
            APT.Common.SmartWriteFile(AddPackagesCMakeFile, PackageAddSubdirectoriesCMake);
        }
    }
    APT.Extensions.AbytekEBT.GenerateProjectCMakeListsFile = function(Scope)
    {
        APT.Extensions.AbytekEBT.EnsureBuildDirectory(Scope.EntryDirectory);

        let ScopeName = Scope.Data.Get("AbytekEBT.Name");

        const AbytekEBTFile = path.join(Scope.EntryDirectory, "AbytekEBT.txt");
        const AbytekEBTFileContent = "";
        if (fs.existsSync(AbytekEBTFile))
        {
            AbytekEBTFileContent = fs.readFileSync(AbytekEBTFile, "utf8");
        }

        const CMakeListsFile = APT.Extensions.AbytekEBT.CalculateCMakeListsFile(Scope.EntryDirectory);
        const CMakeListsFileContent = `
            cmake_minimum_required(VERSION 3.14)

            if(APPLE)
                project("${ScopeName}" LANGUAGES C CXX OBJC OBJCXX)
            else()
                project("${ScopeName}" LANGUAGES C CXX)
            endif()

            set(CMAKE_MODULE_PATH "\${CMAKE_MODULE_PATH};\${ABYTEK_ENGINE_DIR}/CMake")
            include(Abytek/Utilities/SetGlobal)
            include(Abytek/Utilities/ReadKeyValueFile)
            include(Abytek/Utilities/TryFinalizeProject)

            Abytek_SetGlobal(ABYTEK_PROJECT_CMAKE_PASSTHROUGH_FILE "\${ABYTEK_PROJECT_DIR}/Build/CMake-\${ABYTEK_EBT_PROJECT_SIGNATURE}.txt")
            include("\${ABYTEK_PROJECT_CMAKE_PASSTHROUGH_FILE}")

            add_subdirectory("\${ABYTEK_ENGINE_DIR}" "\${ABYTEK_ENGINE_BUILD_DIR}")

            include("\${ABYTEK_PROJECT_BUILD_DIR}/AbytekEBT/AddPackages.cmake")

            set(FETCHCONTENT_BASE_DIR "\${CMAKE_CURRENT_BINARY_DIR}/Dependencies")

            include(Abytek/Utilities/SetupModules)

            include(Abytek/SetupIDE)
            include(Abytek/SetupCompiler)
            include(Abytek/SetupDependencies)

            Abytek_SetGlobal(CMAKE_MODULE_PATH "${"${CMAKE_MODULE_PATH}"};${"${CMAKE_CURRENT_LIST_DIR}"}/CMake")

            if(EXISTS "\${CMAKE_CURRENT_LIST_DIR}/Modules")
                Abytek_SetupModules_MultiplePhases(
                    "${ScopeName}" 
                    "\${CMAKE_CURRENT_LIST_DIR}/Modules"
                )
            endif()

            Abytek_TryFinalizeProject()

            ${AbytekEBTFileContent}
        `;
        APT.Common.SmartWriteFile(CMakeListsFile, CMakeListsFileContent);
    }
    APT.Extensions.AbytekEBT.GeneratePackageCMakeListsFile = function(Scope)
    {
        APT.Extensions.AbytekEBT.EnsureBuildDirectory(Scope.EntryDirectory);

        let ScopeName = Scope.Data.Get("AbytekEBT.Name");

        const AbytekEBTFile = path.join(Scope.EntryDirectory, "AbytekEBT.txt");
        const AbytekEBTFileContent = "";
        if (fs.existsSync(AbytekEBTFile))
        {
            AbytekEBTFileContent = fs.readFileSync(AbytekEBTFile, "utf8");
        }

        const CMakeListsFile = APT.Extensions.AbytekEBT.CalculateCMakeListsFile(Scope.EntryDirectory);
        const CMakeListsFileContent = `
            cmake_minimum_required(VERSION 3.14)

            if(APPLE)
                project("${ScopeName}" LANGUAGES C CXX OBJC OBJCXX)
            else()
                project("${ScopeName}" LANGUAGES C CXX)
            endif()
            
            include(Abytek/Utilities/SetupModules)

            include(Abytek/SetupIDE)
            include(Abytek/SetupCompiler)
            include(Abytek/SetupDependencies)

            Abytek_SetGlobal(CMAKE_MODULE_PATH "${"${CMAKE_MODULE_PATH}"};${"${CMAKE_CURRENT_LIST_DIR}"}/CMake")

            if(EXISTS "\${CMAKE_CURRENT_LIST_DIR}/Modules")
                Abytek_SetupModules_MultiplePhases(
                    "${ScopeName}" 
                    "\${CMAKE_CURRENT_LIST_DIR}/Modules"
                )
            endif()
            
            ${AbytekEBTFileContent}
        `;
        APT.Common.SmartWriteFile(CMakeListsFile, CMakeListsFileContent);
    }
    APT.Extensions.AbytekEBT.CalculateCMakeConfigureExtraArguments = function(
        Scope,
        CMakeInstance
    )
    {
        let ProjectInstance = Scope.Data.Get("AbytekEBT.ProjectInstance");
        let EngineScope = Scope.Data.Get("AbytekEBT.Engine");

        let EntryDirectory = Scope.EntryDirectory;
        let EngineEntryDirectory = EngineScope.EntryDirectory;

        const ScopeCMakeBuildDirectoryConfig = APT.Extensions.AbytekEBT.CalculateCMakeBuildDirectoryConfig(
            EntryDirectory,
            CMakeInstance
        );
        const EngineCMakeBuildDirectoryConfig = APT.Extensions.AbytekEBT.CalculateCMakeBuildDirectoryConfig(
            EngineEntryDirectory,
            CMakeInstance
        );
        
        const ScopeSignature = APT.Extensions.AbytekEBT.CalculateProjectSignature(ProjectInstance);
        const CMakeSignature = APT.Extensions.AbytekEBT.CalculateCMakeSignature(CMakeInstance);

        const PlatformTags = APT.Common.ParsePlatformTags(CMakeInstance.Platform);
        
        let Result = [];
        Result.push(`-DCMAKE_POLICY_VERSION_MINIMUM="3.5"`);

        // The most important
        Result.push(`-DABYTEK_EBT_EXTERNAL_MODE=OFF`);
        Result.push(`-DABYTEK_ENGINE_DIR=${APT.Common.ToCLIArgument(EngineEntryDirectory)}`);
        Result.push(`-DABYTEK_PROJECT_DIR=${APT.Common.ToCLIArgument(EntryDirectory)}`);
        Result.push(`-DABYTEK_EBT_ENVIRONMENT="${CMakeInstance.Environment}"`);
        Result.push(`-DABYTEK_EBT_PLATFORM="${CMakeInstance.Platform}"`);
        Result.push(`-DABYTEK_EBT_CMAKE_GENERATOR="${CMakeInstance.CMakeGenerator}"`);
        Result.push(`-DABYTEK_EBT_CMAKE_CONFIG="${CMakeInstance.CMakeConfig}"`);
        Result.push(`-DABYTEK_EBT_PROCESSOR_ARCHS="${APT.Extensions.CMake.CalculateCMakeValue_Array(ProjectInstance.ProcessorArchs)}"`);
        Result.push(`-DABYTEK_EBT_PROJECT_SIGNATURE="${ScopeSignature}"`);

        // For cmake instances to generate
        Result.push(`-DABYTEK_EBT_PROCESSOR_ARCH="${CMakeInstance.ProcessorArch}"`);
        Result.push(`-DABYTEK_EBT_CMAKE_SIGNATURE="${CMakeSignature}"`);

        //
        Result.push(`-DABYTEK_ENGINE_BUILD_DIR=${APT.Common.ToCLIArgument(EngineCMakeBuildDirectoryConfig.Directory)}`);
        Result.push(`-DABYTEK_PROJECT_BUILD_DIR=${APT.Common.ToCLIArgument(ScopeCMakeBuildDirectoryConfig.Directory)}`);
        return Result;
    }
    APT.Extensions.AbytekEBT.CalculateCMakeConfigureExtraEnv = function(
        Scope,
        CMakeInstance
    )
    {
        let ProjectInstance = Scope.Data.Get("AbytekEBT.ProjectInstance");
        let EngineScope = Scope.Data.Get("AbytekEBT.Engine");

        let EntryDirectory = Scope.EntryDirectory;
        let EngineEntryDirectory = EngineScope.EntryDirectory;

        const ScopeCMakeBuildDirectoryConfig = APT.Extensions.AbytekEBT.CalculateCMakeBuildDirectoryConfig(
            EntryDirectory,
            CMakeInstance
        );
        const EngineCMakeBuildDirectoryConfig = APT.Extensions.AbytekEBT.CalculateCMakeBuildDirectoryConfig(
            EngineEntryDirectory,
            CMakeInstance
        );
        
        const ScopeSignature = APT.Extensions.AbytekEBT.CalculateProjectSignature(ProjectInstance);
        const CMakeSignature = APT.Extensions.AbytekEBT.CalculateCMakeSignature(CMakeInstance);

        const PlatformTags = APT.Common.ParsePlatformTags(CMakeInstance.Platform);
        
        let Result = {};

        // For Ninja, requires finding default MSVC toolchain directory
        if (
            (CMakeInstance.CMakeGenerator == APT.Extensions.CMake.E_Generator.NINJA)
            && PlatformTags.includes(APT.Common.E_PlatformTag.WINDOWS)
        )
        {
            const MSVCEnvironment = APT.Common.GetMSVCEnvironment(CMakeInstance.ProcessorArch);
            Result = {
                ...Result,
                ...MSVCEnvironment,
            }
        }
        return Result;
    }
}


// Application
APT.Extensions.AbytekEBT.CalculateApplicationDescriptorsDirectory = function(BuildDirectory, ProjectSignature)
{
    return path.join(BuildDirectory, "ApplicationDescriptors-" + ProjectSignature);
}
APT.Extensions.AbytekEBT.CalculateApplicationDescriptorsDirectoryJSON = function(ApplicationDescriptorsDirectory)
{
    return path.join(ApplicationDescriptorsDirectory, "JSON");
}
APT.Extensions.AbytekEBT.CalculateApplicationDescriptorsDirectoryCMake = function(ApplicationDescriptorsDirectory)
{
    return path.join(ApplicationDescriptorsDirectory, "CMake");
}
APT.Extensions.AbytekEBT.CalculateApplicationDescriptorFileJSON = function(Directory, Name)
{
    return path.join(Directory, Name + ".json");
}
APT.Extensions.AbytekEBT.CalculateApplicationDescriptorFileCMake = function(Directory, Name)
{
    return path.join(Directory, Name + ".cmake");
}
APT.Extensions.AbytekEBT.GenerateApplicationDescriptors = function(Scope)
{
    const Applications = Scope.Get("AbytekEBT.Applications");
    const ProjectInstancce = Scope.Get("AbytekEBT.ProjectInstance");

    const BuildDirectory = APT.Extensions.AbytekEBT.EnsureBuildDirectory(Scope.EntryDirectory);
    const ProjectSignature = APT.Extensions.AbytekEBT.CalculateProjectSignature(ProjectInstancce);
    const ApplicationDescriptorsDirectory = APT.Extensions.AbytekEBT.CalculateApplicationDescriptorsDirectory(
        BuildDirectory,
        ProjectSignature
    );
    if (fs.existsSync(ApplicationDescriptorsDirectory))
    {
        fs.rmSync(ApplicationDescriptorsDirectory, { recursive: true, force: true });
    }

    const ApplicationDescriptorsDirectoryJSON = APT.Extensions.AbytekEBT.CalculateApplicationDescriptorsDirectoryJSON(
        ApplicationDescriptorsDirectory
    );
    const ApplicationDescriptorsDirectoryCMake = APT.Extensions.AbytekEBT.CalculateApplicationDescriptorsDirectoryCMake(
        ApplicationDescriptorsDirectory
    );
    fs.mkdirSync(ApplicationDescriptorsDirectoryJSON, { recursive: true });
    fs.mkdirSync(ApplicationDescriptorsDirectoryCMake, { recursive: true });

    for (const Application of Applications)
    {
        const ApplicationName = Application.Get("AbytekEBT.Name");
        const CookPipeline = Application.Get("AbytekEBT.CookPipeline");
        const IncludeHeaders = Application.Get("AbytekEBT.IncludeHeaders");
        const ApplicationClass = Application.Get("AbytekEBT.ApplicationClass");
        const ApplicationModuleClasses = Application.Get("AbytekEBT.ApplicationModuleClasses");

        const ApplicationDescriptorFileJSON = APT.Extensions.AbytekEBT.CalculateApplicationDescriptorFileJSON(
            ApplicationDescriptorsDirectoryJSON,
            ApplicationName
        );
        const ApplicationDescriptorFileCMake = APT.Extensions.AbytekEBT.CalculateApplicationDescriptorFileCMake(
            ApplicationDescriptorsDirectoryCMake,
            ApplicationName
        );

        let ApplicationDescriptor = {
            Name: ApplicationName,
            CookPipeline,
            IncludeHeaders,
            ApplicationClass,
            ApplicationModuleClasses
        };
        const ApplicationDescriptorJSON = APT.Common.NiceJSONStringify(ApplicationDescriptor);
        APT.Common.SmartWriteFile(ApplicationDescriptorFileJSON, ApplicationDescriptorJSON);

        let ApplicationDescriptorCMake = ``;
        ApplicationDescriptorCMake += `
            set(ApplicationName ${ApplicationName})
            set(CookPipeline ${CookPipeline})
            set(IncludeHeaders "")
            set(ApplicationClass "${ApplicationClass.replaceAll("\\", "/")}")
            set(ApplicationModuleClasses "")
        `;
        for (const IncludeHeader of IncludeHeaders)
        {
            ApplicationDescriptorCMake += `
                list(APPEND IncludeHeaders "${IncludeHeader.replaceAll("\\", "/")}")
            `;
        }
        for (const ApplicationModuleClass of ApplicationModuleClasses)
        {
            ApplicationDescriptorCMake += `
                list(APPEND ApplicationModuleClasses "${ApplicationModuleClass}")
            `;
        }
        APT.Common.SmartWriteFile(ApplicationDescriptorFileCMake, ApplicationDescriptorCMake);
    }
}


//
APT.Extensions.AbytekEBT.DEFAULT_COOK_PIPELINE = "SAF";


//
APT.Extensions.AbytekEBT.ImportModules = function(ParentScope, ModulesDirectory)
{
    if (!fs.existsSync(ModulesDirectory))
    {
        return;
    }

    const SubDirs = APT.Common.GetSubDirectories(ModulesDirectory);
    for (let SubDir of SubDirs)
    {
        let Scope = ParentScope.Import(SubDir);
        APT.Extensions.AbytekEBT.ImportModules(Scope, path.join(Scope.EntryDirectory, "Modules", "Private"));
        APT.Extensions.AbytekEBT.ImportModules(Scope, path.join(Scope.EntryDirectory, "Modules", "Public"));
    }
}


// Temp project
APT.Extensions.AbytekEBT.CalculateTempProjectEntryDirectory = function(PackageEntryDirectory)
{
    return path.join(PackageEntryDirectory, "Build", "TempProject");
}
APT.Extensions.AbytekEBT.EnsureTempProject = function(Package, Options)
{
    const PackageName = Package.Get("AbytekEBT.Name");

    const TempProjectEntryDirectory = APT.Extensions.AbytekEBT.CalculateTempProjectEntryDirectory(Package.EntryDirectory);
    fs.mkdirSync(TempProjectEntryDirectory, { recursive: true });
    
    APT.Common.SmartWriteFile(
        path.join(TempProjectEntryDirectory, "APT.js"),
        `
            APT.On(
                "Import",
                function()
                {
                    APT.Set("AbytekEBT.Name", "${PackageName}.TempProject");
                    const Package = APT.Import("${Package.EntryDirectory.replaceAll("\\", "/")}");
                    Package.Set(
                        "AbytekEBT.Project", 
                        APT.Scope
                    );
                    APT.Push(
                        "AbytekEBT.Events.BeforePrepare",
                        function()
                        {
                            Package.Get("AbytekEBT.FinalizeImportPackage")();
                        }
                    );
                }
            );
            APT.Extensions.AbytekEBT.SetupProject(this, JSON.parse("${JSON.stringify(Options).replaceAll("\"", "\\\"")}"));
        `
    );

    let TempProjectData = new APT.Core.F_ScopeData();
    TempProjectData.Set("AbytekEBT.IsMainOrTemp", Package.IsMain);
    return Package.Import(TempProjectEntryDirectory, TempProjectData);
}