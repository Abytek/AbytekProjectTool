
const path = require("path");

AMJS.Import("./Common")
AMJS.Import("./CMakeConfigure")
AMJS.Import("./CMake")
AMJS.Import("./Prepare")


APT.Extensions.AbytekEBT.GetDefaultSetupProjectOptions = function()
{
    let Options = new Object();
    Options.IsEngine = false;
    Options.EngineLinkQuery = {
        GitDetails: {
            RemoteURL: "git@github.com:Abytek/Abytek.git"
        }
    };
    return Options;
}

APT.Extensions.AbytekEBT.SetupProject = function(Context, Options)
{
    APT.Extensions.ScopeLinker.Setup(Context);

    let DefaultOptions = APT.Extensions.AbytekEBT.GetDefaultSetupProjectOptions();
    if (Options == null)
    {
        Options = new Object();
    }
    if (Options.IsEngine == null)
    {
        Options.IsEngine = DefaultOptions.IsEngine;
    }
    if (Options.EngineLinkQuery == null)
    {
        Options.EngineLinkQuery = DefaultOptions.EngineLinkQuery;
    }

    Context.APT.On(
        "PrepareSignature",
        function()
        {
            let Platform = Context.APT.GetOrAdd(
                "AbytekEBT.Platform", 
                APT.Common.GetHostPlatform()
            );
            let PlatformTags = APT.Common.ParsePlatformTags(Platform);
            let Environment = Context.APT.GetOrAdd(
                "AbytekEBT.Environment", 
                APT.Extensions.AbytekEBT.GetDefaultEnvironmentForPlatformTags(PlatformTags)
            );
            let CMakeGenerator = Context.APT.GetOrAdd(
                "AbytekEBT.CMakeGenerator", 
                APT.Extensions.CMake.GetDefaultGeneratorForPlatformTags(PlatformTags)
            );
            let CMakeConfig = Context.APT.GetOrAdd(
                "AbytekEBT.CMakeConfig", 
                APT.Extensions.CMake.GetDefaultConfig()
            );
            let ProcessorArchs = Context.APT.GetOrAdd(
                "AbytekEBT.ProcessorArchs", 
                APT.Extensions.AbytekEBT.GetDefaultProcessorArchsForPlatformTags(PlatformTags)
            );

            let ProjectInstanceParams = Context.APT.TransferSignature(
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
    );

    Context.APT.On(
        "PreImport",
        function()
        { 
            let GlobalContext = Context.AMJS.GetGlobalContext();

            Context.APT.Set("AbytekEBT.IsProject", true);

            const IsMainOrTemp = Context.APT.GetOrAdd("AbytekEBT.IsMainOrTemp", Context.APT.Scope.IsMain);

            const ProjectInstanceParams = Context.APT.Get("AbytekEBT.ProjectInstanceParams");
            const ProjectInstance = Context.APT.SetPublic(
                "AbytekEBT.ProjectInstance",
                new APT.Extensions.AbytekEBT.F_ProjectInstance(ProjectInstanceParams)
            );
            const PlatformTags = APT.Common.ParsePlatformTags(ProjectInstance.Platform);
            
            Context.APT.Set("AbytekEBT.Options", Options);

            APT.Extensions.AbytekEBT.InitCMake(Context.APT.Scope);
        }
    );

    Context.APT.On(
        "Import",
        function()
        { 
            let GlobalContext = Context.AMJS.GetGlobalContext();

            const IsMainOrTemp = Context.APT.Get("AbytekEBT.IsMainOrTemp");

            const ProjectInstance = Context.APT.Get("AbytekEBT.ProjectInstance");
            const PlatformTags = APT.Common.ParsePlatformTags(ProjectInstance.Platform);
            
            const Name = Context.APT.GetOrAdd("AbytekEBT.Name", "Project");

            Context.APT.Set("AbytekEBT.Packages", []);
            Context.APT.Set("AbytekEBT.Applications", []);

            const PrepareExclusive = APT.Common.ForwardBool(
                Context.APT.GetOrAddPublic("AbytekEBT.Prepare.Exclusive", false)
            );
            const PrepareEnabled = APT.Common.ForwardBool(
                Context.APT.GetOrAdd("AbytekEBT.Prepare.Enabled", PrepareExclusive || IsMainOrTemp)
            );
            const PrepareMode = Context.APT.GetOrAdd("AbytekEBT.Prepare.Mode", APT.Extensions.AbytekEBT.GetDefaultPrepareMode(PlatformTags));

            // Find & import
            let Engine = null;
            if (Options.IsEngine)
            {
                if (GlobalContext.AbytekEBT == null)
                {
                    GlobalContext.AbytekEBT = {
                        Engines: []
                    };
                }
                GlobalContext.AbytekEBT.Engines.push(Context.APT.Scope);
                
                Engine = Context.APT.Set("AbytekEBT.Engine", Context.APT.Scope);
            }
            else
            {
                let EngineData = new APT.Core.F_ScopeData();
                for (let DataKey of APT.Extensions.AbytekEBT.GetSignatureDataKeys())
                {
                    EngineData.Set(
                        DataKey,
                        Context.APT.Get(DataKey)
                    );
                }

                Engine = APT.Extensions.ScopeLinker.Ensure(Options.EngineLinkQuery, EngineData);
                Engine = Context.APT.Set("AbytekEBT.Engine", Engine);
            }

            // Generate engine path file
            APT.Extensions.AbytekEBT.GenerateEnginePathFile(Context.APT.Scope);     
            
            // Import modules
            APT.Extensions.AbytekEBT.ImportModules(Context.APT.Scope, path.join(Context.APT.Scope.EntryDirectory, "Modules"));     

            //
            if (!Options.IsEngine)
            {
                for (let Application of Engine.Get("AbytekEBT.Applications"))
                {
                    Context.APT.Push(
                        "AbytekEBT.Applications",
                        Application
                    );
                }
            }

            // Broadcast events
            let BeforePrepareEvent = Context.APT.GetOrAdd("AbytekEBT.Events.BeforePrepare", []);
            APT.Common.BroadcastSimpleEvent(BeforePrepareEvent);  

            //
            let ApplicationNames = [];
            for (const Application of Context.APT.Get("AbytekEBT.Applications"))
            {
                ApplicationNames.push(
                    Application.Get("AbytekEBT.Name")
                );
            }

            // 
            let PrepareApplicationFilter = Context.APT.GetOrAdd("AbytekEBT.Prepare.ApplicationFilter", ApplicationNames);

            //
            APT.Extensions.AbytekEBT.GenerateAddPackagesCMakeFiles(Context.APT.Scope);

            // Generate CMakeLists file if needed
            if (!Options.IsEngine)
            {
                APT.Extensions.AbytekEBT.GenerateProjectCMakeListsFile(Context.APT.Scope);
            }

            // Apply cmake definitions
            for (const Application of Context.APT.Get("AbytekEBT.Applications"))
            {
                for (const CMakeDefinition of Application.Get("AbytekEBT.CMake.Definitions"))
                {
                    Context.APT.Push(
                        "AbytekEBT.CMake.Definitions",
                        CMakeDefinition
                    );
                }
                for (const CMakeCodeItem of Application.Get("AbytekEBT.CMake.Code"))
                {
                    Context.APT.Push(
                        "AbytekEBT.CMake.Code",
                        CMakeCodeItem
                    );
                }
                for (const SetupConfigureItem of Application.Get("AbytekEBT.CMake.LowLevelConfigure"))
                {
                    Context.APT.Push(
                        "AbytekEBT.CMake.LowLevelConfigure",
                        SetupConfigureItem
                    );
                }
            }
            for (const Package of Context.APT.Get("AbytekEBT.Packages"))
            {
                for (const CMakeDefinition of Package.Get("AbytekEBT.CMake.Definitions"))
                {
                    Context.APT.Push(
                        "AbytekEBT.CMake.Definitions",
                        CMakeDefinition
                    );
                }
                for (const CMakeCodeItem of Package.Get("AbytekEBT.CMake.Code"))
                {
                    Context.APT.Push(
                        "AbytekEBT.CMake.Code",
                        CMakeCodeItem
                    );
                }
                for (const SetupConfigureItem of Package.Get("AbytekEBT.CMake.LowLevelConfigure"))
                {
                    Context.APT.Push(
                        "AbytekEBT.CMake.LowLevelConfigure",
                        SetupConfigureItem
                    );
                }
            }
            APT.Extensions.AbytekEBT.ApplyCMake(Context.APT.Scope);

            //
            APT.Extensions.AbytekEBT.GenerateCMakeBuildDirectorySignatureFiles(Context.APT.Scope)

            // Generate application descriptors
            APT.Extensions.AbytekEBT.GenerateApplicationDescriptors(Context.APT.Scope);

            // Prepare if needed
            if (PrepareEnabled)
            {
                APT.Extensions.AbytekEBT.Prepare(Context.APT.Scope);
            }
        }
    );
}